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

test('Just Intonation Shruti grammar yields exact 5:4 & 3:2 beatless ratios and structured A-A-B-A resolution', async () => {
  const { SHRUTI_SCALE_GRAMMARS, degreeToJustHz, generateStructuredBarPhrase, createSeededRng } = {
    ...(await loadTS('src/audio/musicalGrammar.ts')),
    createSeededRng(seed) {
      let a = (seed | 0) >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
  };

  const tonicHz = 200;
  const bhupali = SHRUTI_SCALE_GRAMMARS['major-pentatonic'];
  assert.equal(degreeToJustHz(tonicHz, bhupali.justRatios, 0, 0), 200);
  assert.equal(degreeToJustHz(tonicHz, bhupali.justRatios, 2, 0), 250); // Pure 5:4 Shuddha Ga
  assert.equal(degreeToJustHz(tonicHz, bhupali.justRatios, 3, 0), 300); // Pure 3:2 Pa
  assert.equal(degreeToJustHz(tonicHz, bhupali.justRatios, 0, 1), 400); // Exact 2:1 Taar Sa

  // Bar 3 (A_resolve) must settle home onto Tonic Sa (degree 0, octaveOffset 1)
  const rng = createSeededRng(108);
  const bar0 = generateStructuredBarPhrase(0, bhupali, rng, 0.7);
  const bar3 = generateStructuredBarPhrase(3, bhupali, rng, 0.7);
  assert.ok(bar0.length >= 2, 'Question bar generates ascending motif');
  assert.equal(bar3[bar3.length - 1]?.degree, 0, 'Final resolution bar settles on Tonic Sa');
});

test('Taal cycles (Kaherva 8, Dadra 6, Rupak 7) enforce Sam bass vs Khali zero-bass lift', async () => {
  const { TAAL_CYCLES } = await loadTS('src/audio/musicalGrammar.ts');

  const kaherva = TAAL_CYCLES['kaherva-8'];
  assert.equal(kaherva.totalBeats, 8);
  assert.equal(kaherva.beats[0].bol, 'sam');
  assert.equal(kaherva.beats[0].hasBass, true);
  assert.equal(kaherva.beats[4].bol, 'khali');
  assert.equal(kaherva.beats[4].hasBass, false, 'Kaherva beat 5 (Khali) must drop low bayan bass');

  const dadra = TAAL_CYCLES['dadra-6'];
  assert.equal(dadra.totalBeats, 6);
  assert.equal(dadra.beats[3].bol, 'khali');
  assert.equal(dadra.beats[3].hasBass, false);

  const rupak = TAAL_CYCLES['rupak-7'];
  assert.equal(rupak.totalBeats, 7);
  assert.equal(rupak.beats[0].bol, 'khali', 'Rupak uniquely starts on Khali');
  assert.equal(rupak.beats[0].hasBass, false);
  assert.equal(rupak.beats[3].bol, 'tali');
  assert.equal(rupak.beats[3].hasBass, true);
});

test('3-mode Handpan (1:2:2.993 + Helmholtz), Meend glide & Taal Bols disconnect all created Web Audio nodes', async () => {
  const {
    triggerKarplusPluck,
    triggerLegatoVoice,
    triggerTaalBol,
    triggerFeltPiano,
  } = await loadTS('src/audio/focusInstruments.ts');

  let created = 0;
  let disconnected = 0;
  const oscFreqHistory = [];
  const scheduled = [];
  let now = 0;

  const makeParam = (init = 0) => {
    const rec = {
      value: init,
      events: [],
      setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); },
      linearRampToValueAtTime(v, t) { this.value = v; this.events.push(['lin', v, t]); },
      exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push(['exp', v, t]); },
      setTargetAtTime(v, t) { this.value = v; this.events.push(['tgt', v, t]); },
    };
    return rec;
  };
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
    createBiquadFilter: () => ({ ...makeNode(), type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1) }),
    createStereoPanner: () => ({ ...makeNode(), pan: makeParam(0) }),
    createOscillator: () => {
      const freq = makeParam(440);
      oscFreqHistory.push(freq);
      const node = {
        ...makeNode(),
        type: 'sine',
        frequency: freq,
        detune: makeParam(0),
        onended: null,
        stopAt: Infinity,
        start() {},
        stop(when) { this.stopAt = when; },
      };
      scheduled.push(node);
      return node;
    },
  };
  const dest = { connect() {} };

  // 1. Handpan at 392.6 Hz (G4) accented vel = 0.80 -> expects 1:2:2.993 + Helmholtz Gu cavity (4 oscs)
  triggerKarplusPluck(mockCtx, dest, {
    timbre: 'handpan',
    freqHz: 392.6,
    cavityRootHz: 87.3,
    startTime: 0.1,
    durationSec: 2.5,
    velocity01: 0.8,
  });

  const freqsSet = oscFreqHistory.map((p) => p.events[0]?.[1]).filter(Boolean);
  assert.ok(freqsSet.some((f) => Math.abs(f - 392.6 * 1.008) < 1), 'Mode 1 fundamental + strike sag scheduled');
  assert.ok(freqsSet.some((f) => Math.abs(f - 392.6 * 2.0) < 1), 'Mode 2 octave mode scheduled');
  assert.ok(freqsSet.some((f) => Math.abs(f - 392.6 * 2.993) < 1), 'Mode 3 compound fifth (2.993x) scheduled');
  assert.ok(freqsSet.some((f) => f < 130), 'Helmholtz Gu cavity thump scheduled');

  // 2. Flute Meend from 392.6 Hz -> 440 Hz
  const beforeLen = oscFreqHistory.length;
  triggerLegatoVoice(mockCtx, dest, {
    timbre: 'flute-ney',
    freqHz: 440,
    prevFreqHz: 392.6,
    glideSec: 0.14,
    startTime: 0.5,
    durationSec: 3.0,
    velocity01: 0.5,
  });
  const meendEvents = oscFreqHistory[beforeLen].events;
  assert.equal(meendEvents[0][0], 'set');
  assert.ok(Math.abs(meendEvents[0][1] - 392.6) < 0.5, 'Starts smoothly at prevFreqHz');
  assert.equal(meendEvents[1][0], 'exp');
  assert.equal(meendEvents[1][1], 440, 'Glides exponentially to target freqHz');

  // 3. Kaherva Sam (bass+tap) & Khali (zero bass lift) & Octave-drop Felt Piano
  triggerTaalBol(mockCtx, dest, { startTime: 1.0, velocity01: 0.5, bol: 'sam', hasBass: true, rootBassHz: 65 });
  triggerTaalBol(mockCtx, dest, { startTime: 1.8, velocity01: 0.4, bol: 'khali', hasBass: false, rootBassHz: 65 });
  triggerFeltPiano(mockCtx, dest, { freqHz: 440, startTime: 2.0, durationSec: 2.0, velocity01: 0.5, octaveDropStrike: true });

  // Advance virtual clock beyond all stop times -> simulate onended lifecycle firing
  now = 10.0;
  for (const s of scheduled) {
    if (typeof s.onended === 'function') s.onended();
  }
  assert.equal(created - disconnected, 0, `Expected 0 leaked nodes, got ${created - disconnected}`);
});

test('Autonomous Bandish composer walks Sthayi -> Antara -> Taan -> Tihai over Moving Bass & Percussion Fills', async () => {
  const { SHRUTI_SCALE_GRAMMARS } = await loadTS('src/audio/musicalGrammar.ts');
  const { composeNextAvartan } = await loadTS('src/audio/autonomousComposer.ts');

  const yaman = SHRUTI_SCALE_GRAMMARS['lydian-soft'];
  let s = 42;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const bars = Array.from({ length: 8 }, (_, i) => composeNextAvartan(i, yaman, 16, rand));
  assert.equal(bars[0].section, 'sthayi');
  assert.equal(bars[4].section, 'antara');
  assert.equal(bars[6].section, 'taan');
  assert.equal(bars[7].section, 'tihai');

  // Verify Tihai has 3 repetitions closing cleanly toward Sam & turnaround bars carry percussion fills
  assert.ok(bars[7].melody.length >= 9, '3x Tihai contains 3 full pallas');
  assert.ok(bars[4].melody.some((n) => n.octaveOffset === 2), 'Antara lifts cleanly into Taar Saptak octave 2');
  assert.ok(bars[3].fillBols.length >= 2 && bars[7].fillBols.length >= 2, 'Pre-Sam bars trigger turnaround percussion fills');
  assert.ok(new Set(bars.map((b) => b.chordRootDeg)).size >= 3, 'Song moves cleanly across distinct harmonic roots');
  assert.ok(bars.every((b) => b.bass.length === 4), 'Every bar drives a 4-point moving bassline');
});

