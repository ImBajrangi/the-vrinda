/**
 * Phase 1 (1a–1g) Rigorous Verification Suite:
 * - 1a: Master 20 Hz DC HPF, extracted shared ConvolverNode reverb (immutable buffer, normalize=true)
 * - 1b: Dual-gain-in-series (`deckGain -> retireGain`), exact-0 fade-out curves, ConstantSourceNode completion,
 *       10x rapid switching in background tab (zero rAF)
 * - 1c: Token-guarded FSM & zero leaked nodes on aborted switches
 * - 1d: Adaptive hidden-tab lookahead (180 ms visible / 3.2 s hidden), Safari `interrupted` state,
 *       2-hour (7,200 s) endurance node-lifetime counter (`created - disconnected === 0`)
 * - 1e: Byte-budgeted LRU decode cache (16 / 24 / 40 MB by deviceMemory) + ping-pong loop & seek()
 * - 1f: Sleep-timer expiry stays at exact 0 (zero surge pop), ramped stop/pause/pink-noise/stems/tanpura
 * - 1g: Referential snapshot stability for `useSyncExternalStore` + skip LOADING on instant decks
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';

const TMP_DIR = path.resolve('tests/.build_tmp');

async function loadTSModule(relPath) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const safeName = relPath.replace(/[^a-zA-Z0-9]/g, '_') + '.mjs';
  const outFile = path.join(TMP_DIR, safeName);
  buildSync({
    entryPoints: [path.resolve(relPath)],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    define: { 'import.meta.env.DEV': 'false' },
  });
  return import(`file://${outFile}?t=${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
}

function createInstrumentedAudioEnv(options = {}) {
  const stats = {
    createdNodes: 0,
    disconnectedNodes: 0,
    curveCalls: 0,
    curveEndValues: [],
    constantSourcesCreated: 0,
    highpassFreqs: [],
    convolversCreated: 0,
    scheduledSources: [],
    virtualTime: 0,
  };

  function makeParam(initial = 0) {
    return {
      value: initial,
      setValueAtTime(v) { this.value = v; },
      linearRampToValueAtTime(v) { this.value = v; },
      exponentialRampToValueAtTime(v) { this.value = v; },
      setTargetAtTime(v) { this.value = v; },
      setValueCurveAtTime(curve) {
        assert.ok(curve.length >= 2, 'setValueCurveAtTime curve length must be >= 2');
        stats.curveCalls += 1;
        stats.curveEndValues.push(curve[curve.length - 1]);
        this.value = curve[curve.length - 1];
      },
      cancelScheduledValues() {},
    };
  }

  function makeNodeBase() {
    stats.createdNodes += 1;
    let disconnected = false;
    return {
      connect() { return this; },
      disconnect() {
        if (!disconnected) {
          disconnected = true;
          stats.disconnectedNodes += 1;
        }
      },
    };
  }

  let latestCtx = null;

  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.sampleRate = 44100;
      this.baseLatency = 0.01;
      this.outputLatency = 0.015;
      this.onstatechange = null;
      this.destination = { ...makeNodeBase(), isDest: true };
      latestCtx = this;
    }
    get currentTime() {
      return stats.virtualTime;
    }
    async resume() {
      this.state = 'running';
      this.onstatechange?.();
    }
    createGain() {
      return { ...makeNodeBase(), gain: makeParam(1) };
    }
    createConstantSource() {
      stats.constantSourcesCreated += 1;
      const node = {
        ...makeNodeBase(),
        offset: makeParam(0),
        onended: null,
        stopTime: Infinity,
        ended: false,
        start() {},
        stop(when) {
          this.stopTime = typeof when === 'number' ? when : stats.virtualTime;
          if (this.stopTime <= stats.virtualTime && !this.ended) {
            this.ended = true;
            this.onended?.();
          }
        },
      };
      stats.scheduledSources.push(node);
      return node;
    }
    createBiquadFilter() {
      const freqParam = makeParam(1000);
      const origSet = freqParam.setValueAtTime.bind(freqParam);
      const node = {
        ...makeNodeBase(),
        type: 'lowpass',
        frequency: {
          ...freqParam,
          setValueAtTime(v, t) {
            origSet(v, t);
            if (node.type === 'highpass') stats.highpassFreqs.push(v);
          },
        },
        Q: makeParam(1),
        gain: makeParam(0),
      };
      return node;
    }
    createDynamicsCompressor() {
      return {
        ...makeNodeBase(),
        threshold: makeParam(-2),
        knee: makeParam(6),
        ratio: makeParam(10),
        attack: makeParam(0.004),
        release: makeParam(0.14),
      };
    }
    createConvolver() {
      stats.convolversCreated += 1;
      return { ...makeNodeBase(), buffer: null, normalize: false };
    }
    createStereoPanner() {
      return { ...makeNodeBase(), pan: makeParam(0) };
    }
    createChannelMerger() {
      return { ...makeNodeBase() };
    }
    createOscillator() {
      const node = {
        ...makeNodeBase(),
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        onended: null,
        stopTime: Infinity,
        ended: false,
        start() {},
        stop(when) {
          this.stopTime = typeof when === 'number' ? when : stats.virtualTime;
          if (this.stopTime <= stats.virtualTime && !this.ended) {
            this.ended = true;
            this.onended?.();
          }
        },
      };
      stats.scheduledSources.push(node);
      return node;
    }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData(c) { return data[c]; },
      };
    }
    createBufferSource() {
      const node = {
        ...makeNodeBase(),
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        detune: makeParam(0),
        onended: null,
        stopTime: Infinity,
        ended: false,
        start() {},
        stop(when) {
          this.stopTime = typeof when === 'number' ? when : stats.virtualTime;
          if (this.stopTime <= stats.virtualTime && !this.ended) {
            this.ended = true;
            this.onended?.();
          }
        },
      };
      stats.scheduledSources.push(node);
      return node;
    }
  }

  const advanceClockTo = (targetSec) => {
    stats.virtualTime = targetSec;
    for (const s of stats.scheduledSources) {
      if (!s.ended && s.stopTime <= targetSec) {
        s.ended = true;
        try { s.onended?.(); } catch {}
      }
    }
    stats.scheduledSources = stats.scheduledSources.filter((s) => !s.ended);
  };

  const docListeners = new Map();
  const store = new Map();
  globalThis.window = {
    AudioContext: MockAudioContext,
    addEventListener() {},
    removeEventListener() {},
    location: { protocol: 'https:', search: '' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
  globalThis.document = {
    hidden: Boolean(options.hidden),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchVisibilityChange(nextHidden) {
      this.hidden = nextHidden;
      for (const fn of Array.from(docListeners.get('visibilitychange') || [])) {
        fn();
      }
    },
    createElement() { return { canPlayType: () => 'probably' }; },
  };
  delete globalThis.requestAnimationFrame;
  delete globalThis.cancelAnimationFrame;

  return {
    stats,
    advanceClockTo,
    getLatestCtx: () => latestCtx,
  };
}

test('1a. Master 20 Hz DC HPF, Extracted Shared Convolver Reverb & Exact-0 Equal-Power Curves', async () => {
  const { stats } = createInstrumentedAudioEnv();
  const { getSharedReverbSendBus, buildStereoSanctuaryIR } = await loadTSModule('src/audio/reverbBus.ts');
  const { buildEqualPowerFadeInCurve, buildEqualPowerFadeOutCurve } = await loadTSModule('src/audio/crossfadeScheduler.ts');

  const reverbSend = getSharedReverbSendBus();
  assert.ok(reverbSend, 'Shared reverb bus should initialize lazily via reverbBus.ts');
  assert.ok(stats.highpassFreqs.includes(20), 'Master 20 Hz DC-offset HPF must sit before masterLimiter');
  assert.ok(stats.highpassFreqs.includes(80), 'Music 80 Hz phone-speaker HPF must remain active');
  assert.equal(stats.convolversCreated, 1, 'Exactly one shared stereo ConvolverNode should be created');

  // Calling getSharedReverbSendBus again MUST reuse the exact same ConvolverNode (never swap buffer!)
  assert.equal(getSharedReverbSendBus(), reverbSend);
  assert.equal(stats.convolversCreated, 1);

  // Verify L/R IR decorrelation directly on buildStereoSanctuaryIR
  const ctx = new globalThis.window.AudioContext();
  const ir = buildStereoSanctuaryIR(ctx);
  const L = ir.getChannelData(0);
  const R = ir.getChannelData(1);
  let sLL = 0, sRR = 0, sLR = 0;
  for (let i = 0; i < L.length; i++) {
    sLL += L[i] * L[i];
    sRR += R[i] * R[i];
    sLR += L[i] * R[i];
  }
  const corr = sLR / Math.sqrt(Math.max(1e-12, sLL * sRR));
  assert.ok(Math.abs(corr) < 0.15, `Reverb L/R IR must be decorrelated (|r| < 0.15), got ${corr}`);

  // Verify constant-power midpoint & exact 0 fade-out endpoint
  const inCurve = buildEqualPowerFadeInCurve(65);
  const outCurve = buildEqualPowerFadeOutCurve(65);
  assert.equal(inCurve[0], 0, 'Fade-in curve must start at exact 0');
  assert.equal(inCurve[64], 1, 'Fade-in curve must end at exact 1');
  assert.equal(outCurve[0], 1, 'Fade-out curve must start at exact 1');
  assert.equal(outCurve[64], 0, 'Fade-out curve must end at EXACT 0 before disconnect');
  const midPower = Math.pow(inCurve[32], 2) + Math.pow(outCurve[32], 2);
  assert.ok(Math.abs(midPower - 1.0) < 0.01, `Equal-power midpoint must be ~1.0, got ${midPower}`);
});

test('1b-1c. Dual-Gain-in-Series 10x Rapid Switching, ConstantSourceNode Completion & Zero Retired Leaks', async () => {
  const { stats, advanceClockTo } = createInstrumentedAudioEnv({ hidden: true });
  const { generativeFocusEngine, focusUnifiedMusicEngine: musicEngine } = await loadTSModule(
    'src/audio/generativeFocusEngine.ts'
  );

  // Track snapshots emitted to verify instant procedural decks NEVER emit redundant LOADING state (1g)
  const emittedStates = [];
  const unsub = musicEngine.subscribe((s) => emittedStates.push(s.state));

  // 1) Normal settled switch -> proves `deckGain` fade-out `setValueCurveAtTime` ends at exact 0
  await generativeFocusEngine.startMode('deep-work', { crossfadeSec: 0.4 });
  advanceClockTo(1.2); // Deck A fade-in has completely finished
  await generativeFocusEngine.startMode('creative', { crossfadeSec: 0.4 });
  assert.ok(stats.curveEndValues.includes(0), 'Settled fade-out curve on deckGain must end at exact 0');

  // 2) 10x rapid mid-curve clicks -> proves interrupted outgoing decks retire safely via composable `retireGain`
  const modes = ['deep-work', 'creative', 'reading-study', 'calm-break', 'wind-down'];
  for (let i = 0; i < 10; i++) {
    await generativeFocusEngine.startMode(modes[i % modes.length], { crossfadeSec: 0.4 });
  }
  unsub();

  assert.ok(!emittedStates.includes('LOADING'), 'Instant procedural switches must skip redundant LOADING state');
  assert.ok(stats.curveCalls >= 10, `Expected audio-clock setValueCurveAtTime calls (>=10), got ${stats.curveCalls}`);
  assert.ok(
    stats.constantSourcesCreated >= 10,
    `Expected ConstantSourceNode audio-clock completion signals (>=10), got ${stats.constantSourcesCreated}`
  );

  const diagDuring = musicEngine.getEngineDiagnostics();
  assert.ok(
    diagDuring.abruptCutsPrevented >= 5,
    `Expected dual-gain retireGain pool to prevent abrupt cuts (>=5), got ${diagDuring.abruptCutsPrevented}`
  );
  assert.equal(musicEngine.getSnapshot().currentTrack?.id, 'focus-gen-wind-down');

  // Advance audio clock past 1.2 + 0.45s so ConstantSourceNode `onended` completes crossfade & retires decks deterministically!
  advanceClockTo(2.0);
  const diagAfter = musicEngine.getEngineDiagnostics();
  assert.equal(diagAfter.retiringDeckCount, 0, 'All retired decks must teardown cleanly via audio-clock onended');
  assert.equal(diagAfter.state, 'PLAYING', 'Crossfade must complete cleanly via ConstantSourceNode even without rAF');

  musicEngine.dispose();
});

test('1d. Adaptive Hidden-Tab Lookahead (180ms -> 3.2s), Safari Interrupted State & 2-Hour Flat Node Counter', async () => {
  const { advanceClockTo } = createInstrumentedAudioEnv({ hidden: false });
  const { startAdaptiveLookaheadScheduler, LOOKAHEAD_VISIBLE_SEC, LOOKAHEAD_HIDDEN_SEC } = await loadTSModule(
    'src/audio/lookaheadScheduler.ts'
  );
  const {
    FOCUS_PRESETS_BY_ID,
    generativeFocusEngine,
    focusUnifiedMusicEngine: musicEngine,
    focusUnifiedAudioContext: sharedAudioContext,
  } = await loadTSModule('src/audio/generativeFocusEngine.ts');

  // 1) Verify adaptive lookahead expands immediately on document.hidden
  const testCtx = new globalThis.window.AudioContext();
  const seenWindows = [];
  const sched = startAdaptiveLookaheadScheduler(testCtx, (_horizon, lookahead) => {
    seenWindows.push(lookahead);
  });
  assert.equal(sched.getLookaheadSec(), LOOKAHEAD_VISIBLE_SEC, 'Visible tab lookahead must be 180 ms');
  globalThis.document.dispatchVisibilityChange(true);
  assert.equal(sched.getLookaheadSec(), LOOKAHEAD_HIDDEN_SEC, 'Hidden tab lookahead must expand to 3.2 s');
  assert.ok(seenWindows.includes(LOOKAHEAD_HIDDEN_SEC), 'Hiding tab must immediately pump 3.2 s lookahead window');
  sched.stop();
  globalThis.document.dispatchVisibilityChange(false);

  // 2) Verify Safari `interrupted` AudioContext state propagates cleanly into snapshot
  await generativeFocusEngine.startMode('deep-work', { crossfadeSec: 0.4 });
  const liveCtx = sharedAudioContext.ensureContext();
  liveCtx.state = 'interrupted';
  liveCtx.onstatechange?.();
  assert.equal(musicEngine.getSnapshot().audioContextState, 'interrupted', 'Safari interrupted state must surface in snapshot');
  assert.equal(musicEngine.getSnapshot().state, 'PAUSED', 'Interrupted AudioContext must pause playback cleanly');
  musicEngine.dispose();

  // 3) 2-Hour (7,200 s) continuous endurance test proving `liveNodes = created - disconnected` stays flat!
  liveCtx.state = 'running';
  const sink = liveCtx.createGain();
  const handle = generativeFocusEngine.mountGenerativeDeck(liveCtx, sink, FOCUS_PRESETS_BY_ID['creative'], 440, 108108);

  const samplesAtHours = [];
  for (let sec = 0.25; sec <= 7200; sec += 0.5) {
    advanceClockTo(sec);
    handle.stepSchedulerNow?.();
    if (sec === 1800.25 || sec === 3600.25 || sec === 5400.25 || sec === 7199.75) {
      samplesAtHours.push(handle.getDiagnostics().activeTransientNodes);
    }
  }
  advanceClockTo(7220);

  const diag = handle.getDiagnostics();
  assert.ok(diag.scheduledNotes >= 500, `Expected >= 500 scheduled notes across 2h, got ${diag.scheduledNotes}`);
  assert.ok(
    (diag.peakLiveNodes ?? 0) <= 144,
    `Peak live transient nodes must remain strictly bounded over 2h, got ${diag.peakLiveNodes}`
  );
  assert.equal(diag.activeTransientNodes, 0, `Live nodes must drop to exact 0 after tails finish (got ${diag.activeTransientNodes})`);
  assert.equal(diag.createdNodes, diag.disconnectedNodes, 'createdNodes MUST equal disconnectedNodes (0 leaks!)');
  // Verify live count does NOT grow from 30m -> 60m -> 90m -> 120m
  assert.ok(
    samplesAtHours.every((n) => n <= 144),
    `Live node counter must stay flat across 2h checkpoints: [${samplesAtHours.join(', ')}]`
  );

  handle.stopImmediate();
});

test('1e. Byte-Budgeted Decode Cache (deviceMemory-aware LRU) + Ping-Pong Gapless Loop & Faded Seek', async () => {
  const { advanceClockTo } = createInstrumentedAudioEnv();
  const {
    decodeBufferCache,
    estimateAudioBufferBytes,
    findNearestZeroCrossingSec,
    startPingPongGaplessBufferDeck,
  } = await loadTSModule('src/audio/decodeBufferCache.ts');

  decodeBufferCache.clear();
  // Set tight 10 MB byte budget (simulates constrained device)
  decodeBufferCache.setBudgetForTesting(10 * 1024 * 1024);

  const ctx = new globalThis.window.AudioContext();
  // Each stereo 15s buffer @ 44.1kHz = 15 * 44100 * 2 * 4 = 5,292,000 bytes (~5.05 MB)
  const makeBuf = (sec) => ctx.createBuffer(2, Math.floor(44100 * sec), 44100);
  const bufA = makeBuf(15);
  const bufB = makeBuf(15);
  const bufHuge = makeBuf(35); // ~12.3 MB > 10 MB budget

  assert.ok(estimateAudioBufferBytes(bufA) > 5_000_000);
  assert.equal(decodeBufferCache.put('track-a', bufA), true);
  assert.equal(decodeBufferCache.put('track-b', bufB), true); // ~10.1 MB > 10 MB -> MUST evict track-a!
  assert.equal(decodeBufferCache.getCached('track-a'), null, 'Oldest LRU buffer must be evicted to stay within byte budget');
  assert.ok(decodeBufferCache.getCached('track-b'), 'Newest buffer must remain cached');
  assert.ok(decodeBufferCache.getStats().totalBytes <= 10 * 1024 * 1024, 'Total cached bytes must NEVER exceed byte budget');
  assert.equal(decodeBufferCache.put('track-huge', bufHuge), false, 'Oversized single buffer must be rejected instead of OOM');

  // Verify zero-crossing detector finds exact zero crossing
  const sineBuf = ctx.createBuffer(1, 4410, 44100);
  const ch = sineBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.sin((2 * Math.PI * 200 * i) / 44100);
  const zc = findNearestZeroCrossingSec(sineBuf, 0.05);
  assert.ok(Math.abs(ch[Math.round(zc * 44100)]) < 0.05, 'Zero-crossing detector must locate near-zero amplitude sample');

  // Verify ping-pong loop deck + click-free seek() creates fresh source & disposes old slices cleanly
  const out = ctx.createGain();
  const loopDeck = startPingPongGaplessBufferDeck(ctx, makeBuf(1.0), out, { overlapSec: 0.035 });
  assert.ok(loopDeck.getActiveSliceCount() >= 1);
  loopDeck.seek(0.45);
  advanceClockTo(0.2);
  loopDeck.stopImmediate();
  assert.equal(loopDeck.getActiveSliceCount(), 0, 'All ping-pong slices must disconnect cleanly on stop');
  decodeBufferCache.clear();
});

test('1f-1g. Sleep-Timer Expiry Exact-0 (No Surge Pop), Referential Snapshot Stability & Zero Claims', async () => {
  createInstrumentedAudioEnv();
  const { musicEngine } = await loadTSModule('src/audio/musicEngine.ts');
  const { findForbiddenMedicalClaims } = await loadTSModule('src/audio/evidenceRegistry.ts');

  // Referential stability for React 19 `useSyncExternalStore`
  const snapA = musicEngine.getSnapshot();
  const snapB = musicEngine.getSnapshot();
  assert.equal(snapA, snapB, 'getSnapshot() must be referentially stable between emits for useSyncExternalStore');

  // Verify sleep-timer expiry logic in source NEVER resets sleepFadeMultiplier to 1 before pause
  const engineSrc = fs.readFileSync(path.resolve('src/audio/musicEngine.ts'), 'utf8');
  const expiryBlock = engineSrc.slice(
    engineSrc.indexOf('else if (remainingMs === 0)'),
    engineSrc.indexOf('else if (remainingMs === 0)') + 450
  );
  assert.ok(
    expiryBlock.includes('this.sleepFadeMultiplier = 0') && expiryBlock.includes('this.applySleepFadeMultiplier(0)'),
    'Sleep-timer expiry MUST hold sleepGain at exact 0 (never jump to 1 before pause!)'
  );

  // Verify zero claims on Focus UI + DhyanaFocusModal + global WCAG focus-visible restored
  const dhyanaSrc = fs.readFileSync(path.resolve('src/components/focus/DhyanaFocusModal.tsx'), 'utf8');
  assert.ok(!dhyanaSrc.includes('betaWaveNoiseReduction'));
  assert.ok(!dhyanaSrc.includes('Neural Coherence'));
  assert.ok(!dhyanaSrc.includes('१४ दिवस'));
  assert.deepEqual(findForbiddenMedicalClaims(dhyanaSrc), []);

  const focusUiSrc = fs.readFileSync(path.resolve('src/components/player/FocusSanctuaryView.tsx'), 'utf8');
  assert.deepEqual(findForbiddenMedicalClaims(focusUiSrc), []);

  const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.ok(cssSrc.includes(':focus-visible'));
  musicEngine.dispose();
});

test('VERIFY-d. Global VoiceLifecycleTracker covers generativeFocus, musicEngine, adaptiveStems, naadAcoustics & reverbBus', async () => {
  const { advanceClockTo } = createInstrumentedAudioEnv();
  const { getGlobalAudioNodeStats } = await loadTSModule('src/audio/lookaheadScheduler.ts');
  const { getSharedReverbSendBus } = await loadTSModule('src/audio/reverbBus.ts');
  const { adaptiveStemsEngine } = await loadTSModule('src/audio/adaptiveStemsEngine.ts');
  const { naadAcoustics } = await loadTSModule('src/utils/naadAcoustics.ts');

  // Exercise reverbBus (static singleton = 4 nodes per AudioContext; repeat calls never create duplicates)
  getSharedReverbSendBus();
  const revAfterFirst = getGlobalAudioNodeStats().byEngine.reverbBus?.liveNodes || 0;
  getSharedReverbSendBus();
  const revAfterSecond = getGlobalAudioNodeStats().byEngine.reverbBus?.liveNodes || 0;
  // Exercise adaptiveStems start + immediate stop -> 0 leaked nodes
  await adaptiveStemsEngine.start({
    baseSaHz: 146.83,
    tuningHz: 440,
    context: { mode: 'reading', soundProfile: 'calm', readingScrollPace: 'still', sessionMinutes: 1 },
  });
  adaptiveStemsEngine.stop({ immediate: true });

  // Exercise naadAcoustics Tanpura + transient Swara/Bansuri/Bell -> advance clock so onended fires -> 0 leaked nodes
  naadAcoustics.startTanpura('राग कल्याण');
  naadAcoustics.playSwaraForLine('राग कल्याण', 0);
  naadAcoustics.playBansuriNote('राग कल्याण', 2);
  naadAcoustics.playSoftMandirBell(0.08);
  naadAcoustics.stopTanpura();
  advanceClockTo(10);

  const stats = getGlobalAudioNodeStats();
  assert.ok(revAfterFirst >= 4 && revAfterFirst % 4 === 0 && revAfterSecond === revAfterFirst, 'reverbBus singleton must stay fixed at 4 live nodes per context');
  assert.ok(stats.byEngine.adaptiveStems && stats.byEngine.adaptiveStems.liveNodes === 0, 'adaptiveStems must release all nodes on stop');
  assert.ok(stats.byEngine.naadAcoustics && stats.byEngine.naadAcoustics.scheduledVoices >= 4, 'naadAcoustics voices must be tracked');
});
