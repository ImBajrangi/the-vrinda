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
