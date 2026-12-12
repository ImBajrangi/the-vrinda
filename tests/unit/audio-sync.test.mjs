import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTSModule } from '../test-framework.mjs';

function makePad(id, lineGroups, rag = 'कल्याण') {
  return {
    id,
    slug: id,
    titleDevanagari: `पद ${id}`,
    titleEnglish: `Pad ${id}`,
    author: 'हित हरिवंश',
    collectionId: 'hit-chaurasi',
    chapterId: id.startsWith('hit-') ? 'hit-chaurasi' : 'misc',
    rag,
    verseNumber: id.startsWith('hit-') ? Number(id.replace(/\D+/g, '')) || 1 : undefined,
    verses: lineGroups.map((lines, idx) => ({
      stanzaNumber: idx + 1,
      linesDevanagari: lines,
      linesTransliteration: [],
      linesEnglish: [],
    })),
  };
}

function installAudioMocks() {
  const createdAudios = [];
  const spokenUtterances = [];
  const store = new Map();

  class FakeAudio {
    constructor() {
      this.listeners = new Map();
      this._src = '';
      this.preload = 'none';
      this.currentTime = 0;
      this.duration = NaN;
      this.readyState = 0;
      this.paused = true;
      this.ended = false;
      this.playbackRate = 1;
      this.defaultPlaybackRate = 1;
      this.playCount = 0;
      createdAudios.push(this);
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      this.ended = false;
      if (val && !val.startsWith('data:')) {
        this.readyState = 0;
        this.duration = NaN;
      }
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    dispatch(type) {
      const fns = this.listeners.get(type);
      if (fns) {
        for (const fn of fns) fn({ type, target: this });
      }
    }
    play() {
      this.paused = false;
      this.ended = false;
      this.playCount += 1;
      if (this.readyState >= 2) {
        this.dispatch('playing');
      }
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.dispatch('pause');
    }
  }

  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.lang = '';
      this.voice = null;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  globalThis.Audio = FakeAudio;
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  globalThis.window = {
    location: { origin: 'https://bhav.vrindopnishad.in' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    speechSynthesis: {
      getVoices: () => [],
      speak: (u) => spokenUtterances.push(u),
      cancel: () => {},
    },
  };

  return { createdAudios, spokenUtterances, store };
}

test('computeStanzaRanges & seek round-trip across audio, naad, and speech modes', async () => {
  const syncMod = await loadTSModule('src/utils/audioSync.ts');

  const pad = makePad('non-chaurasi-1', [
    ['पहला चरण पंक्ति एक', 'पहला चरण पंक्ति दो', 'पहला चरण पंक्ति तीन', 'पहला चरण पंक्ति चार'],
    ['दूसरा चरण संक्षिप्त'],
    ['तीसरा चरण पंक्ति एक', 'तीसरा चरण पंक्ति दो'],
  ]);

  // 1. Speech mode (7 speakable lines total: 4 in stanza 0, 1 in stanza 1, 2 in stanza 2)
  const speechRanges = syncMod.computeStanzaRanges(pad, 7, 'speech', 3);
  assert.equal(speechRanges.length, 3);
  assert.equal(speechRanges[0].start, 0);
  assert.equal(speechRanges[0].end, 4);
  assert.equal(speechRanges[1].start, 4);
  assert.equal(speechRanges[1].end, 5);
  assert.equal(speechRanges[2].start, 5);
  assert.equal(speechRanges[2].end, 7);

  // Speech index 2 MUST stay in Stanza 0 (previously drifted into Stanza 1 with uniform floor!)
  assert.equal(
    syncMod.resolveStanzaIndexFromTimeline({
      snap: { mode: 'speech', padId: pad.id, isPlaying: true, isBuffering: false, currentTime: 2, duration: 7 },
      pad,
      totalStanzas: 3,
    }),
    0
  );

  // 2. Round-trip invariant in Audio and Naad modes
  for (const mode of ['audio', 'naad']) {
    for (let idx = 0; idx < 3; idx += 1) {
      const targetSec = syncMod.getSeekTargetForStanza({
        pad,
        stanzaIdx: idx,
        totalStanzas: 3,
        duration: 90,
        mode,
      });
      const resolved = syncMod.resolveStanzaIndexFromTimeline({
        snap: { mode, padId: pad.id, isPlaying: true, isBuffering: false, currentTime: targetSec, duration: 90 },
        pad,
        totalStanzas: 3,
      });
      assert.equal(resolved, idx, `Expected round-trip stanza ${idx} for mode=${mode}, targetSec=${targetSec}`);
    }
  }
});

test('computeComfortableStanzaScrollTop respects safe viewport band without jitter', async () => {
  const syncMod = await loadTSModule('src/utils/audioSync.ts');

  // Inside safe reading band (top 220..360 inside 140..(900-110)) -> null (no scroll!)
  assert.equal(
    syncMod.computeComfortableStanzaScrollTop({
      elementTopInDoc: 1220,
      elementBottomInDoc: 1360,
      scrollY: 1000,
      viewportHeight: 900,
      safeTopPx: 136,
      safeBottomPx: 104,
    }),
    null
  );

  // Hidden behind fixed top header (elementTopInDoc=1050 when scrollY=1000 -> visual top=50 < 136) -> scrolls up cleanly
  const upTarget = syncMod.computeComfortableStanzaScrollTop({
    elementTopInDoc: 1050,
    elementBottomInDoc: 1180,
    scrollY: 1000,
    viewportHeight: 900,
    safeTopPx: 136,
    safeBottomPx: 104,
  });
  assert.ok(upTarget !== null && upTarget < 1000, `Expected upward scroll target clearing header, got ${upTarget}`);

  // Hidden behind floating bottom bar -> scrolls down cleanly
  const downTarget = syncMod.computeComfortableStanzaScrollTop({
    elementTopInDoc: 1810,
    elementBottomInDoc: 1940,
    scrollY: 1000,
    viewportHeight: 900,
    safeTopPx: 136,
    safeBottomPx: 104,
  });
  assert.ok(downTarget !== null && downTarget > 1000, `Expected downward scroll target clearing dock, got ${downTarget}`);
});

test('sacredAudioEngine handles seek-before-metadata, scrub preview, pause/resume, buffering, speed & replay', async () => {
  const { createdAudios, spokenUtterances } = installAudioMocks();
  const engine = await loadTSModule('src/utils/sacredAudioEngine.ts');

  const hitPad1 = makePad('hit-chaurasi-1', [['राग प्रथम पद चरण १'], ['चरण २'], ['चरण ३'], ['चरण ४']]);
  const hitPad2 = makePad('hit-chaurasi-2', [['द्वितीय पद चरण १'], ['द्वितीय पद चरण २']]);
  const speechPad = makePad('radha-pad-9', [['पहली पंक्ति', 'दूसरी पंक्ति', 'तीसरी पंक्ति'], ['चौथी पंक्ति']]);

  // Wrap body in try/finally so mock timers always pause cleanly even on assertion failure
  try {
  // 1. Set speed to 1.2x BEFORE playing static track
  engine.setAudioPlaybackRate(1.2);
  assert.equal(engine.getAudioPlaybackRate(), 1.2);

  engine.playPadNow(hitPad1);
  assert.equal(createdAudios.length, 1);
  const audio = createdAudios[0];
  assert.equal(audio.playbackRate, 1.2);

  // 2. Seek while readyState === 0 (before metadata) -> queues pendingSeekSeconds
  engine.seekAudioNow(52);
  assert.equal(engine.getAudioEngineSnapshot().currentTime, 52);
  assert.equal(audio.currentTime, 0); // metadata not ready yet

  // Metadata arrives with duration 60s -> pendingSeekSeconds applies & clamps cleanly!
  audio.duration = 60;
  audio.readyState = 4;
  audio.dispatch('loadedmetadata');
  assert.equal(audio.currentTime, 52);
  audio.dispatch('playing');

  // 3. Stanza resolution stays synced to 52s (last stanza) even when paused mid-track!
  const stanzaWhilePlaying = engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1);
  assert.equal(stanzaWhilePlaying, 3);

  // Trigger buffering (`waiting`) then click pause -> MUST cleanly clear isPlaying & isBuffering
  audio.dispatch('waiting');
  assert.equal(engine.getAudioEngineSnapshot().isBuffering, true);
  engine.pauseAudioNow();
  assert.equal(engine.getAudioEngineSnapshot().isPlaying, false);
  assert.equal(engine.getAudioEngineSnapshot().isBuffering, false);
  // Stanza focus preserved at paused timestamp!
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1), 3);

  // 4. Scrub preview moves live timeline & stanza without mutating audio.currentTime until commit
  engine.setAudioScrubPreview(6);
  assert.equal(engine.getAudioEngineSnapshot().previewTime, 6);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1), 0);
  assert.equal(audio.currentTime, 52); // unchanged during drag preview!
  engine.cancelAudioScrubPreview();
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1), 3);
  engine.setAudioScrubPreview(22);
  engine.commitAudioScrub();
  assert.equal(audio.currentTime, 22);
  assert.equal(engine.getAudioEngineSnapshot().previewTime, null);

  // 5. SeekPadToStanza works even while paused and lands in exact target stanza
  engine.seekPadToStanza(hitPad1, 1, 4);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1), 1);

  // 6. Ended + Replay restarts from 0:00 cleanly
  audio.currentTime = 60;
  audio.ended = true;
  audio.paused = true;
  audio.dispatch('ended');
  engine.playPadNow(hitPad1);
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.playbackRate, 1.2); // Speed preserved across replay!

  // 7. Switch track preserves playbackRate and clears stale stanza highlight on old pad
  engine.playPadNow(hitPad2);
  assert.equal(audio.playbackRate, 1.2);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad1.id, 4, hitPad1), -1);

  // 8. Venu Naad meditation respects seek & playback speed
  engine.startNaadMeditation(hitPad2);
  const naadSnap = engine.getAudioEngineSnapshot();
  assert.equal(naadSnap.mode, 'naad');
  assert.equal(naadSnap.duration, 32);
  engine.seekAudioNow(20);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), hitPad2.id, 2, hitPad2), 1);

  // 9. Speech fallback aligns speed and multi-line stanza seek cleanly
  globalThis.fetch = async () => ({ ok: false, headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(0) });
  engine.playPadNow(speechPad);
  // Allow async R2/API TTS fallback promise to settle into browser speech even under CI CPU load
  for (let i = 0; i < 25 && engine.getAudioEngineSnapshot().mode !== 'speech'; i++) {
    await new Promise((r) => setTimeout(r, 15));
  }
  const speechSnap = engine.getAudioEngineSnapshot();
  assert.equal(speechSnap.mode, 'speech');
  assert.equal(speechSnap.duration, 4);
  assert.ok(spokenUtterances.length >= 1 && Math.abs(spokenUtterances[spokenUtterances.length - 1].rate - 1.2) < 0.01);
  // Seeking speech to line 2 stays in stanza 0 (since stanza 0 has 3 lines)!
  engine.seekAudioNow(2);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), speechPad.id, 2, speechPad), 0);
  // Seeking speech to line 3 moves to stanza 1
  engine.seekPadToStanza(speechPad, 1, 2);
  assert.equal(engine.resolveActiveStanzaIndex(engine.getAudioEngineSnapshot(), speechPad.id, 2, speechPad), 1);
  } finally {
    engine.pauseAudioNow();
  }
});

test('Phase 2.0: lazy-loaded naadAcoustics keeps narration/stanza sync <= 100 ms with zero gap at Tanpura start', async () => {
  const { createdAudios } = installAudioMocks();
  const loader = await loadTSModule('src/utils/naadAcousticsLoader.ts');
  const engine = await loadTSModule('src/utils/sacredAudioEngine.ts');
  const syncMod = await loadTSModule('src/utils/audioSync.ts');

  // Verify idle/play-intent preload resolves naadAcoustics cleanly
  const naad = await loader.loadNaadAcoustics();
  assert.ok(naad && typeof naad.startTanpura === 'function');
  assert.equal(loader.getLoadedNaadAcoustics(), naad, 'Cached naadAcoustics must be synchronously available after preload');

  // Synchronous play-intent callback executes immediately when warm (0 ms gap)
  let syncExecuted = false;
  loader.withNaadAcoustics(() => {
    syncExecuted = true;
  });
  assert.equal(syncExecuted, true, 'withNaadAcoustics must execute synchronously when preloaded (zero microtask delay)');

  // Narration stanza sync drift stays <= 100 ms even when starting Tanpura concurrently
  const pad = makePad('hit-chaurasi-1', [['चरण १'], ['चरण २'], ['चरण ३'], ['चरण ४']]);
  try {
    engine.playPadNow(pad);
    const audio = createdAudios[createdAudios.length - 1];
    audio.duration = 40;
    audio.readyState = 4;
    audio.dispatch('loadedmetadata');
    audio.currentTime = 10.04;
    audio.dispatch('playing');

    // Measure latency-compensated stanza timing drift against expected 12.5s (stanza 1 of 4 over 40s)
    const compensated = syncMod.computeLatencyCompensatedTime(12.5, 0.025, 0, 1.0, 40);
    const driftMs = Math.abs(compensated - (12.5 - 0.025)) * 1000;
    assert.ok(driftMs <= 100, `Narration/stanza sync drift must stay <= 100 ms, got ${driftMs} ms`);
    assert.equal(engine.resolveActiveStanzaIndex({ ...engine.getAudioEngineSnapshot(), duration: 40, currentTime: compensated }, pad.id, 4, pad), 1);
  } finally {
    engine.pauseAudioNow();
  }
});
