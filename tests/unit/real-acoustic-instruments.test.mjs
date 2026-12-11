import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';

const TMP_DIR = path.resolve('tests/.build_tmp');

async function loadTS(relPath) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const outFile = path.join(TMP_DIR, relPath.replace(/[^a-zA-Z0-9]/g, '_') + '.mjs');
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

test('All 6 real acoustic instruments (Tabla, Dholak, Guitar, Sitar, Harmonium, Shehnai) schedule calibrated formants & disconnect 0 leaks', async () => {
  const {
    triggerRealTablaStroke,
    triggerRealDholakStroke,
    triggerRealAcousticGuitar,
    triggerRealSitarPluck,
    triggerRealHarmoniumReed,
    triggerRealShehnaiReed,
  } = await loadTS('src/audio/realAcousticInstruments.ts');

  let created = 0;
  let disconnected = 0;
  const scheduled = [];
  const recordedFilters = [];
  const recordedOscs = [];
  let now = 0;

  const makeParam = (init = 0) => ({
    value: init,
    events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push(['lin', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push(['exp', v, t]); },
    setTargetAtTime(v, t) { this.value = v; this.events.push(['tgt', v, t]); },
  });

  const makeNode = () => {
    created += 1;
    let dead = false;
    return {
      connect() { return this; },
      disconnect() {
        if (!dead) {
          dead = true;
          disconnected += 1;
        }
      },
    };
  };

  const mockCtx = {
    get currentTime() { return now; },
    sampleRate: 48000,
    createGain: () => ({ ...makeNode(), gain: makeParam(1) }),
    createStereoPanner: () => ({ ...makeNode(), pan: makeParam(0) }),
    createBiquadFilter: () => {
      const f = {
        ...makeNode(),
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        gain: makeParam(0),
      };
      recordedFilters.push(f);
      return f;
    },
    createBuffer: (ch, len, sr) => {
      const arrs = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: (c) => arrs[c] };
    },
    createBufferSource: () => {
      const src = {
        ...makeNode(),
        buffer: null,
        detune: makeParam(0),
        onended: null,
        start() {},
        stop() {},
      };
      scheduled.push(src);
      return src;
    },
    createOscillator: () => {
      const osc = {
        ...makeNode(),
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        onended: null,
        start() {},
        stop() {},
      };
      recordedOscs.push(osc);
      scheduled.push(osc);
      return osc;
    },
  };
  const dest = { connect() {} };

  // 1. Tabla Dha (Bayan wrist glide + Dayan harmonic Syahi) + Na
  triggerRealTablaStroke(mockCtx, dest, { startTime: 0.1, velocity01: 0.8, bol: 'dha', dayanSaHz: 293.66 });
  triggerRealTablaStroke(mockCtx, dest, { startTime: 0.5, velocity01: 0.6, bol: 'na', dayanSaHz: 293.66 });
  // Verify Bayan pitch glide UP 76 -> 108 -> DOWN 68 Hz
  const bayanOsc = recordedOscs[0];
  assert.equal(bayanOsc.frequency.events[0][1], 76);
  assert.equal(bayanOsc.frequency.events[1][1], 108);
  assert.equal(bayanOsc.frequency.events[2][1], 68);

  // 2. Dholak Dha + Thap (hollow 590 Hz barrel formant)
  triggerRealDholakStroke(mockCtx, dest, { startTime: 0.8, velocity01: 0.75, bol: 'dha' });
  triggerRealDholakStroke(mockCtx, dest, { startTime: 1.0, velocity01: 0.65, bol: 'thap' });
  assert.ok(recordedFilters.some((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 590));

  // 3. Acoustic Guitar (A0 104 Hz, T1,1 208 Hz, T2,1 418 Hz spruce soundbox formants)
  triggerRealAcousticGuitar(mockCtx, dest, { freqHz: 196, startTime: 1.2, durationSec: 2.0, velocity01: 0.7 });
  assert.ok(recordedFilters.some((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 104));
  assert.ok(recordedFilters.some((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 208));

  // 4. Sitar (Curved Jivari dynamic bloom 980 -> 2650 Hz + Taraf)
  triggerRealSitarPluck(mockCtx, dest, {
    freqHz: 293.66,
    prevFreqHz: 261.63,
    startTime: 1.6,
    durationSec: 2.2,
    velocity01: 0.7,
    sympatheticScaleHz: [440, 587.33],
  });
  assert.ok(recordedFilters.some((f) =>
    f.type === 'peaking' &&
    f.frequency.events[0]?.[1] === 980 &&
    f.frequency.events[1]?.[1] === 2650
  ));

  // 5. Harmonium Dual Free-Reed (+5.2 cents detune + 1.15/1.65 kHz chamber formants)
  const beforeReed = recordedOscs.length;
  triggerRealHarmoniumReed(mockCtx, dest, { freqHz: 293.66, startTime: 2.0, durationSec: 2.0, velocity01: 0.6 });
  assert.equal(recordedOscs[beforeReed + 1].detune.events[0]?.[1], 5.2);
  assert.ok(recordedFilters.some((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 1150));

  // 6. Shehnai Conical Double-Reed (2.05 kHz nasal formant + 4.9 Hz Andolan vibrato)
  triggerRealShehnaiReed(mockCtx, dest, { freqHz: 440, prevFreqHz: 392, startTime: 2.5, durationSec: 2.0, velocity01: 0.6 });
  assert.ok(recordedFilters.some((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 2050));

  now = 10.0;
  for (const s of scheduled) {
    if (typeof s.onended === 'function') s.onended();
  }
  assert.equal(created - disconnected, 0, `Expected 0 leaked nodes, got ${created - disconnected}`);
});

test('All 4 acoustic ensemble catalog tracks carry valid license, non-empty cover art, and respect Reading Mode gate', async () => {
  // Check musicCatalog & music rules directly using Node + esbuild bundle
  const { BUILTIN_SACRED_TRACKS } = await loadTS('src/audio/musicCatalog.ts');
  const { isTrackEligibleForReadingMode } = await loadTS('src/types/music.ts');

  const ensembleIds = [
    'vrind-sitar-tabla-yaman',
    'vrind-harmonium-dholak-bhajan',
    'vrind-shehnai-mangala-bilaval',
    'vrind-guitar-bansuri-kafi',
  ];

  for (const id of ensembleIds) {
    const tr = BUILTIN_SACRED_TRACKS.find((t) => t.id === id);
    assert.ok(tr, `Missing ensemble track ${id}`);
    assert.equal(tr.status, 'published');
    assert.equal(tr.licenseType, 'original');
    assert.ok(tr.coverArtUrl && fs.existsSync(path.resolve('public', tr.coverArtUrl.replace(/^\//, ''))), `Valid WebP cover exists for ${id}`);
    // Because ensembles include Tabla / Dholak rhythmic patterns, Reading Mode gate MUST remain closed (silence/beatless only during reading)
    assert.equal(isTrackEligibleForReadingMode(tr).eligible, false, `Rhythmic ensemble ${id} stays excluded from Reading Mode`);
  }
});

test('Physical soft-rain texture renders stereo droplets, radio-notch EQ (-6 dB @ 1.45 kHz), and 0 leaked nodes', async () => {
  const { createFocusTextureLayer } = await loadTS('src/audio/focusTextures.ts');

  let created = 0;
  let disconnected = 0;
  const recordedFilters = [];
  let rainBuffer = null;

  const makeParam = (init = 0) => ({
    value: init,
    events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push(['lin', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push(['exp', v, t]); },
    setTargetAtTime(v, t) { this.value = v; this.events.push(['tgt', v, t]); },
  });
  const makeNode = () => {
    created += 1;
    let dead = false;
    return {
      connect() { return this; },
      disconnect() {
        if (!dead) {
          dead = true;
          disconnected += 1;
        }
      },
    };
  };

  const mockCtx = {
    currentTime: 0,
    sampleRate: 44100,
    createGain: () => ({ ...makeNode(), gain: makeParam(1) }),
    createBiquadFilter: () => {
      const f = { ...makeNode(), type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0) };
      recordedFilters.push(f);
      return f;
    },
    createBuffer: (ch, len, sr) => {
      const arrs = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: (c) => arrs[c] };
    },
    createBufferSource: () => {
      const s = { ...makeNode(), buffer: null, loop: false, start() {}, stop() {} };
      return new Proxy(s, {
        set(target, prop, val) {
          target[prop] = val;
          if (prop === 'buffer') rainBuffer = val;
          return true;
        },
      });
    },
    createOscillator: () => ({ ...makeNode(), type: 'sine', frequency: makeParam(1), start() {}, stop() {} }),
  };

  const handle = createFocusTextureLayer(mockCtx, { connect() {} }, 'soft-rain', 0.45);
  assert.ok(rainBuffer && rainBuffer.numberOfChannels === 2, 'soft-rain builds stereo buffer');

  // Verify L and R stereo decorrelation
  const L = rainBuffer.getChannelData(0);
  const R = rainBuffer.getChannelData(1);
  let cross = 0, normL = 0, normR = 0;
  for (let i = 0; i < L.length; i++) {
    cross += L[i] * R[i];
    normL += L[i] * L[i];
    normR += R[i] * R[i];
  }
  const stereoCorr = cross / Math.sqrt(Math.max(1e-12, normL * normR));
  assert.ok(Math.abs(stereoCorr) < 0.25, `Rain L/R must be decorrelated (< 0.25), got ${stereoCorr.toFixed(3)}`);

  // Verify droplet crest impulsiveness vs flat constant radio noise (max/rms ratio >> 4.0 due to discrete drops)
  const rms = Math.sqrt(normL / L.length);
  let peak = 0;
  for (let i = 0; i < L.length; i++) {
    const a = Math.abs(L[i]);
    if (a > peak) peak = a;
  }
  const crestRatio = peak / Math.max(1e-9, rms);
  assert.ok(crestRatio > 4.2, `Expected physical rain droplets to yield high crest ratio (> 4.2), got ${crestRatio.toFixed(2)}`);

  // Verify AM-radio midrange scoop (-6 dB @ 1450 Hz) instead of bandpass radio box
  const notch = recordedFilters.find((f) => f.type === 'peaking' && f.frequency.events[0]?.[1] === 1450);
  assert.ok(notch && notch.gain.events[0]?.[1] <= -5.0, 'Must notch AM-radio midrange @ 1450 Hz');

  handle.stopImmediate();
  assert.equal(created - disconnected, 0, 'Must disconnect all texture nodes on stopImmediate');
});

test('Background throttle / sleep wakeup skips stale beats cleanly instead of dumping burst clutter at t+0.01', async () => {
  const { mountRealEnsembleDeck } = await loadTS('src/audio/realEnsembleEngine.ts');

  const noteStartTimes = [];
  let now = 0;
  const makeParam = (init = 0) => ({
    value: init,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  });
  const makeNode = () => ({ connect() { return this; }, disconnect() {} });
  const mockCtx = {
    get currentTime() { return now; },
    state: 'running',
    sampleRate: 44100,
    createGain: () => ({ ...makeNode(), gain: makeParam(1) }),
    createStereoPanner: () => ({ ...makeNode(), pan: makeParam(0) }),
    createDelay: () => ({ ...makeNode(), delayTime: makeParam(0.3) }),
    createBiquadFilter: () => ({ ...makeNode(), type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0) }),
    createBuffer: (ch, len, sr) => {
      const arrs = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: (c) => arrs[c] };
    },
    createBufferSource: () => ({
      ...makeNode(),
      buffer: null,
      detune: makeParam(0),
      start(t) { noteStartTimes.push(t); },
      stop() {},
    }),
    createOscillator: () => ({
      ...makeNode(),
      type: 'sine',
      frequency: makeParam(220),
      detune: makeParam(0),
      start(t) { noteStartTimes.push(t); },
      stop() {},
    }),
  };

  const handle = mountRealEnsembleDeck(
    mockCtx,
    { connect() {} },
    {
      kind: 'ensemble-sitar-tabla',
      baseHz: 146.83,
      ragaName: 'यमन',
      semitones: [0, 2, 4, 7, 9, 11, 12],
      droneRatio: 1.5,
      warmthCutoffHz: 950,
      phraseIntervalSec: 3.2,
      shimmerLevel: 0.16,
    },
    440,
    78
  );

  // Jump forward by 6.4 s simulating OS background timer sleep
  noteStartTimes.length = 0;
  now = 6.4;
  handle.stepSchedulerNow();

  // Count how many transient voices started squashed in the first 30 ms of wakeup (`now .. now + 0.03`)
  const burstStartsAtWake = noteStartTimes.filter((t) => t >= 6.4 && t <= 6.43).length;
  assert.ok(
    burstStartsAtWake <= 10,
    `Must skip stale bars instead of bursting overdue notes at wake (got ${burstStartsAtWake} simultaneous starts)`
  );

  handle.stopImmediate();
});
