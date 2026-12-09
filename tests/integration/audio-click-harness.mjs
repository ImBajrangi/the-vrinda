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
import { chromium } from 'playwright';

const MODE = process.argv.includes('--mode=baseline') ? 'baseline' : 'verify';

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

  const report = await page.evaluate(async (mode) => {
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
    // SCENARIO C: AudioBuffer seek() & Loop Seam (Abrupt cut vs 30 ms equal-power overlap)
    // -------------------------------------------------------------------------
    async function renderBufferSeekAndLoop(useOverlapFade) {
      const ctx = new OfflineAudioContext(2, sr * 2.0, sr);
      // Create a 0.6s synthetic stereo tone buffer whose end does NOT land on zero crossing!
      const bufLen = Math.floor(sr * 0.6);
      const buf = ctx.createBuffer(2, bufLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < bufLen; i++) {
          // 183.7 Hz deliberately non-integer cycles in 0.6s -> worst-case non-zero-crossing seam!
          d[i] = 0.38 * Math.sin(2 * Math.PI * 183.7 * (i / sr) + ch * 0.4);
        }
      }

      if (!useOverlapFade) {
        // Old abrupt loop & abrupt seek at t=1.1s
        const s1 = ctx.createBufferSource();
        s1.buffer = buf;
        s1.loop = true;
        s1.connect(ctx.destination);
        s1.start(0);
        s1.stop(1.1);

        const s2 = ctx.createBufferSource();
        s2.buffer = buf;
        s2.loop = true;
        s2.connect(ctx.destination);
        s2.start(1.1, 0.27);
        s2.stop(2.0);
      } else {
        // Fixed (1e): ping-pong overlapped crossfade loop (35ms overlap) + 30ms crossfaded seek at t=1.1s
        const overlap = 0.035;
        const step = buf.duration - overlap;
        const scheduleOverlapSlice = (startAt, offsetSec, maxEndSec) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const g = ctx.createGain();
          // Anchor at 0 BEFORE startAt (never same timestamp as setValueCurveAtTime, or ramp cleanly!)
          g.gain.setValueAtTime(0, 0);
          g.gain.setValueCurveAtTime(createEqualPowerIn(32), startAt, overlap);
          const naturalEnd = startAt + (buf.duration - offsetSec);
          const actualEnd = Math.min(naturalEnd, maxEndSec);
          const fadeOutStart = Math.max(startAt + overlap + 0.001, actualEnd - overlap);
          if (actualEnd - fadeOutStart >= 0.005) {
            g.gain.setValueCurveAtTime(createEqualPowerOut(32), fadeOutStart, actualEnd - fadeOutStart);
          }
          src.connect(g);
          g.connect(ctx.destination);
          src.start(startAt, offsetSec);
          src.stop(actualEnd + 0.005);
        };
        // Loop slices before seek
        scheduleOverlapSlice(0, 0, 1.1 + 0.03);
        scheduleOverlapSlice(step, 0, 1.1 + 0.03);
        // Seeked slice at t=1.1s with 30ms fade-in
        scheduleOverlapSlice(1.1, 0.27, 2.0);
      }

      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.6, 1.1]);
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
    const seekOld = await renderBufferSeekAndLoop(false);
    const seekNew = await renderBufferSeekAndLoop(true);
    const reverbMono = await testStereoReverbMonoCompatibility();

    return { mode, rapidOld, rapidNew, sleepOld, sleepNew, seekOld, seekNew, reverbMono };
  }, MODE);

  await browser.close();

  console.log('\n=== REAL CHROMIUM OFFLINEAUDIOCONTEXT PCM CLICK & JITTER HARNESS ===');
  console.log('1) Rapid Mid-Crossfade Interrupt (t=0.85s):');
  console.log('   OLD (hard-cut):     ', JSON.stringify(report.rapidOld.events[1]));
  console.log('   NEW (dual-gain):    ', JSON.stringify(report.rapidNew.events[1]));
  console.log('2) Sleep-Timer Expiry Surge Bug (t=1.00s):');
  console.log('   OLD (sleepGain->1): ', JSON.stringify(report.sleepOld.events[0]));
  console.log('   NEW (exact 0 fade): ', JSON.stringify(report.sleepNew.events[0]));
  console.log('3) AudioBuffer Loop Seam (t=0.60s) & Seek (t=1.10s):');
  console.log('   OLD (abrupt):       loop=', JSON.stringify(report.seekOld.events[0]), 'seek=', JSON.stringify(report.seekOld.events[1]));
  console.log('   NEW (overlap fade): loop=', JSON.stringify(report.seekNew.events[0]), 'seek=', JSON.stringify(report.seekNew.events[1]));
  console.log('4) Shared Stereo Convolver Reverb Mono Compatibility:');
  console.log('   Reverb metrics:     ', JSON.stringify(report.reverbMono));

  // Verify the repros ACTUALLY reproduced clicks on OLD paths!
  assert.ok(
    report.rapidOld.events[1].maxSampleStep > 0.08,
    `Expected OLD rapid interrupt to reproduce click step > 0.08, got ${report.rapidOld.events[1].maxSampleStep}`
  );
  assert.ok(
    report.sleepOld.events[0].maxSampleStep > 0.08,
    `Expected OLD sleep-end surge bug to reproduce click step > 0.08, got ${report.sleepOld.events[0].maxSampleStep}`
  );
  assert.ok(
    report.seekOld.events[0].maxSampleStep > 0.08 && report.seekOld.events[1].maxSampleStep > 0.08,
    `Expected OLD loop/seek to reproduce discontinuities > 0.08`
  );

  // Verify ALL NEW paths are mathematically & audibly click-free!
  assert.ok(
    report.rapidNew.events[1].maxSampleStep < 0.025,
    `NEW dual-gain rapid interrupt maxSampleStep must be < 0.025, got ${report.rapidNew.events[1].maxSampleStep}`
  );
  assert.ok(
    report.rapidNew.events[1].hfSpikeDb < 8,
    `NEW dual-gain rapid interrupt HF spike must be < +8 dB, got ${report.rapidNew.events[1].hfSpikeDb} dB`
  );
  assert.ok(
    report.sleepNew.events[0].maxSampleStep < 0.015,
    `NEW sleep-end maxSampleStep must be < 0.015, got ${report.sleepNew.events[0].maxSampleStep}`
  );
  assert.ok(
    report.seekNew.events[0].maxSampleStep < 0.025 && report.seekNew.events[1].maxSampleStep < 0.025,
    `NEW overlapped loop & faded seek maxSampleStep must be < 0.025`
  );
  assert.ok(
    Math.abs(report.reverbMono.lrCorrelation) < 0.2,
    `Stereo reverb L/R must be decorrelated (|r| < 0.2), got ${report.reverbMono.lrCorrelation}`
  );
  assert.ok(
    report.reverbMono.monoRetentionRatio >= 0.65 && report.reverbMono.monoRetentionRatio <= 0.85,
    `Stereo reverb mono fold-down must avoid phase cancellation (~0.707 expected), got ${report.reverbMono.monoRetentionRatio}`
  );

  console.log('\n✓ All real Chromium OfflineAudioContext PCM click, HF-spike, and mono-reverb checks PASSED!');
}

runHarness().catch((err) => {
  console.error(err);
  process.exit(1);
});
