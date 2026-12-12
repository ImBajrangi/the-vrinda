import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTSModule } from '../test-framework.mjs';

function installWebAudioAndDomMocks() {
  const store = new Map();
  let createdContextCount = 0;

  class FakeAudioParam {
    constructor(val = 1) {
      this.value = val;
      this.history = [];
    }
    setValueAtTime(v) {
      this.value = v;
      this.history.push(['set', v]);
    }
    linearRampToValueAtTime(v) {
      this.value = v;
      this.history.push(['lin', v]);
    }
    exponentialRampToValueAtTime(v) {
      this.value = v;
      this.history.push(['exp', v]);
    }
    setTargetAtTime(v) {
      this.value = v;
      this.history.push(['target', v]);
    }
    setValueCurveAtTime(curve) {
      if (curve && curve.length > 0) this.value = curve[curve.length - 1];
      this.history.push(['curve', this.value]);
    }
    cancelScheduledValues() {}
  }

  class FakeAudioNode {
    connect() {}
    disconnect() {}
  }

  class FakeGainNode extends FakeAudioNode {
    constructor() {
      super();
      this.gain = new FakeAudioParam(1);
    }
  }

  class FakeBiquadFilterNode extends FakeAudioNode {
    constructor() {
      super();
      this.type = 'lowpass';
      this.frequency = new FakeAudioParam(18000);
      this.Q = new FakeAudioParam(1);
      this.gain = new FakeAudioParam(0);
    }
  }

  class FakeCompressorNode extends FakeAudioNode {
    constructor() {
      super();
      this.threshold = new FakeAudioParam(-2.5);
      this.knee = new FakeAudioParam(6);
      this.ratio = new FakeAudioParam(10);
      this.attack = new FakeAudioParam(0.004);
      this.release = new FakeAudioParam(0.14);
    }
  }

  class FakeOscillatorNode extends FakeAudioNode {
    constructor() {
      super();
      this.type = 'sine';
      this.frequency = new FakeAudioParam(440);
      this.stopped = false;
    }
    start() {}
    stop() {
      this.stopped = true;
    }
  }

  class FakeBufferSourceNode extends FakeAudioNode {
    constructor() {
      super();
      this.buffer = null;
      this.loop = false;
    }
    start() {}
    stop() {}
  }

  class FakeAudioContext {
    constructor() {
      createdContextCount += 1;
      this.state = 'suspended';
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = new FakeAudioNode();
      this.onstatechange = null;
    }
    async resume() {
      this.state = 'running';
      if (this.onstatechange) this.onstatechange();
    }
    createGain() {
      return new FakeGainNode();
    }
    createBiquadFilter() {
      return new FakeBiquadFilterNode();
    }
    createDynamicsCompressor() {
      return new FakeCompressorNode();
    }
    createOscillator() {
      return new FakeOscillatorNode();
    }
    createBuffer(channels, length, rate) {
      return { channels, length, sampleRate: rate, duration: length / rate };
    }
    createBufferSource() {
      return new FakeBufferSourceNode();
    }
  }

  const listeners = new Map();
  const localStorageMock = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
  };

  globalThis.window = {
    AudioContext: FakeAudioContext,
    localStorage: localStorageMock,
    location: { origin: 'https://bhav.vrindopnishad.in', search: '', protocol: 'https:' },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      listeners.get(evt?.type)?.forEach((fn) => fn(evt));
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  globalThis.localStorage = localStorageMock;
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
    createElement() {
      return {
        canPlayType(mime) {
          if (mime.includes('opus')) return 'probably';
          if (mime.includes('mp4')) return 'maybe';
          return '';
        },
      };
    },
  };
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 5);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

  return {
    getCreatedContextCount: () => createdContextCount,
    store,
  };
}

test('sharedAudioContext math: equal-power crossfade, LUFS clamp, and perceptual taper', async () => {
  const {
    computeEqualPowerCrossfade,
    computeLufsTrimGain,
    dbToLinearGain,
    perceptualSliderToGain,
  } = await loadTSModule('src/audio/sharedAudioContext.ts');

  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const { outGain, inGain } = computeEqualPowerCrossfade(t);
    const powerSum = outGain * outGain + inGain * inGain;
    assert.ok(Math.abs(powerSum - 1) < 1e-6, `Equal power violated at t=${t}: ${powerSum}`);
  }

  // Loud track (-10 LUFS) attenuated cleanly toward -18 LUFS (-8 dB)
  const loudTrim = computeLufsTrimGain(-10, -18);
  assert.ok(loudTrim < 0.45 && loudTrim > 0.35, `Expected ~0.398 gain for -8 dB trim, got ${loudTrim}`);
  // Extremely quiet track (-40 LUFS) clamped at +6 dB max boost (~2.0x)
  const quietTrim = computeLufsTrimGain(-40, -18);
  assert.ok(Math.abs(quietTrim - dbToLinearGain(6)) < 1e-4);

  // Perceptual curve gives fine quiet steps
  assert.equal(perceptualSliderToGain(0), 0);
  assert.ok(perceptualSliderToGain(0.25) < 0.15);
  assert.equal(perceptualSliderToGain(1), 1);
});

test('selectTrackAudioSource adapts bitrate for Data Saver and codec capabilities', async () => {
  installWebAudioAndDomMocks();
  const { selectTrackAudioSource } = await loadTSModule('src/audio/musicEngine.ts');

  const multiTrack = {
    id: 'test-multi',
    slug: 'test-multi',
    title: 'Test',
    titleDevanagari: 'टेस्ट',
    artist: 'Studio',
    album: 'A',
    durationSec: 120,
    mood: 'focus',
    instruments: [],
    language: 'Instrumental',
    tags: [],
    loopable: true,
    loudnessLufs: -18,
    audioVariants: {
      low: { opus: '/audio/music/test/64k.webm', aac: '/audio/music/test/64k.m4a', kbps: 64 },
      standard: { opus: '/audio/music/test/128k.webm', aac: '/audio/music/test/128k.m4a', kbps: 128 },
    },
    coverArtUrl: '/assets/darshan/radhavallabh-phool.webp',
    licenseType: 'original',
    licenseSource: 'In-house',
    rightsHolder: 'Vrindopnishad',
    status: 'published',
  };

  const normalSrc = selectTrackAudioSource(multiTrack, { dataSaver: false });
  assert.equal(normalSrc.url, '/audio/music/test/128k.webm');
  assert.equal(normalSrc.kbps, 128);

  const saverSrc = selectTrackAudioSource(multiTrack, { dataSaver: true });
  assert.equal(saverSrc.url, '/audio/music/test/64k.webm');
  assert.equal(saverSrc.kbps, 64);
});

test('musicEngine FSM handles single AudioContext, crossfade, ducking, voice-only, sleep timer, and silent scriptures', async () => {
  const { getCreatedContextCount } = installWebAudioAndDomMocks();
  const { musicEngine } = await loadTSModule('src/audio/musicEngine.ts');

  // Start built-in licensed track
  const started = await musicEngine.playTrack('vrind-nikunj-bilaval', { userInitiated: true });
  assert.equal(started, true);
  assert.equal(getCreatedContextCount(), 1, 'Must reuse strictly ONE shared AudioContext');

  const snap1 = musicEngine.getSnapshot();
  assert.ok(snap1.state === 'PLAYING' || snap1.state === 'CROSSFADING');
  assert.equal(snap1.currentTrack?.id, 'vrind-nikunj-bilaval');

  // Switch track triggers deck swap & crossfade without creating extra AudioContext
  const prevDeck = snap1.activeDeck;
  const switched = await musicEngine.playTrack('vrind-sandhya-yaman', { userInitiated: true });
  assert.equal(switched, true);
  assert.equal(getCreatedContextCount(), 1);
  assert.notEqual(musicEngine.getSnapshot().activeDeck, prevDeck);

  // Auto-ducking engages immediately on narration playback & restores cleanly
  musicEngine.setNarrationDucking(true);
  assert.equal(musicEngine.getSnapshot().isDucked, true);
  musicEngine.setNarrationDucking(false);
  await new Promise((r) => setTimeout(r, 520));
  assert.equal(musicEngine.getSnapshot().isDucked, false);

  // Sleep timer activates & cancels cleanly
  musicEngine.setSleepTimer('minutes', 15);
  assert.equal(musicEngine.getSnapshot().sleepTimer.active, true);
  assert.equal(musicEngine.getSnapshot().sleepTimer.totalMinutes, 15);
  musicEngine.setSleepTimer('off');
  assert.equal(musicEngine.getSnapshot().sleepTimer.active, false);

  // Sacred silence rule gently suppresses playback on silent scripture
  const silentRes = musicEngine.applyContentContext({
    surface: 'ritual',
    contentType: 'ritual',
    contentId: 'gayatri-mantra',
  });
  assert.equal(silentRes.isSilent, true);
  assert.equal(musicEngine.getSnapshot().isSilentContext, true);
  assert.equal(musicEngine.getSnapshot().state, 'PAUSED');

  // Voice-only mode mutes/suppresses ambient channel
  await musicEngine.setVoiceOnly(true);
  assert.equal(musicEngine.getSnapshot().preferences.voiceOnly, true);
  assert.equal(musicEngine.getSnapshot().isMuted, true);

  musicEngine.dispose();
  assert.equal(musicEngine.getSnapshot().state, 'STOPPED');
});

test('Safari WebKit detection, synchronous unlockSync, and MediaElementSource bypass', async () => {
  installWebAudioAndDomMocks();
  const { detectSafariWebKit, sharedAudioContext } = await loadTSModule('src/audio/sharedAudioContext.ts');

  assert.equal(
    detectSafariWebKit(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
    ),
    true
  );
  assert.equal(
    detectSafariWebKit(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    ),
    true
  );
  assert.equal(
    detectSafariWebKit(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1'
    ),
    false
  );
  assert.equal(
    detectSafariWebKit(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    ),
    false
  );

  // unlockSync synchronously creates & triggers the 1-sample unlock buffer BEFORE any async await
  const okSync = sharedAudioContext.unlockSync();
  assert.equal(typeof okSync, 'boolean');

  // attachCleanNarrationElement skips createMediaElementSource on Safari/iOS WebKit so <audio> never stalls at 0:00
  const origNav = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
      },
    });
    const fakeEl = /** @type {HTMLAudioElement} */ ({});
    assert.equal(sharedAudioContext.attachCleanNarrationElement(fakeEl), false);
    assert.equal(sharedAudioContext.isNarrationElementAttached(fakeEl), false);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: origNav,
    });
  }
});
