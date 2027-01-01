import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTSModule } from '../test-framework.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');

function installAudioDomStubs() {
  const store = new Map();
  const listeners = new Map();

  class FakeAudioParam {
    constructor(val = 1) {
      this.value = val;
    }
    setValueAtTime(v) {
      this.value = v;
    }
    linearRampToValueAtTime(v) {
      this.value = v;
    }
    exponentialRampToValueAtTime(v) {
      this.value = v;
    }
    setTargetAtTime(v) {
      this.value = v;
    }
    setValueCurveAtTime(c) {
      if (c && c.length > 0) this.value = c[c.length - 1];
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

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = new FakeAudioNode();
    }
    async resume() {
      this.state = 'running';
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
    createMediaElementSource() {
      return new FakeAudioNode();
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: new FakeAudioParam(440),
        detune: new FakeAudioParam(0),
        connect() {},
        disconnect() {},
        start() {},
        stop() {},
      };
    }
    createBuffer(channels, length, rate) {
      return { channels, length, sampleRate: rate, duration: length / rate };
    }
    createBufferSource() {
      return { buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, stop() {} };
    }
  }

  function createFakeAudioEl() {
    const evts = new Map();
    return {
      src: '',
      preload: '',
      crossOrigin: '',
      loop: false,
      volume: 1,
      muted: false,
      currentTime: 0,
      duration: 180,
      paused: true,
      canPlayType(mime) {
        if (mime.includes('mpeg') || mime.includes('mp3')) return 'probably';
        if (mime.includes('opus')) return 'probably';
        return '';
      },
      addEventListener(type, fn) {
        if (!evts.has(type)) evts.set(type, new Set());
        evts.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        evts.get(type)?.delete(fn);
      },
      removeAttribute() {},
      load() {
        evts.get('canplay')?.forEach((fn) => fn());
      },
      async play() {
        this.paused = false;
        evts.get('playing')?.forEach((fn) => fn());
      },
      pause() {
        this.paused = true;
      },
    };
  }

  const localStorageMock = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
  };

  globalThis.Audio = function FakeAudio() {
    return createFakeAudioEl();
  };
  globalThis.window = {
    Audio: globalThis.Audio,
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
    createElement(tag) {
      if (tag === 'audio') return createFakeAudioEl();
      return { canPlayType: () => '' };
    },
  };
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 5);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
}

test('published music albums & tracks: exact count, MP3 & WebP assets on disk, license & AI disclosure', async () => {
  const { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } = await loadTSModule('src/data/publishedMusicAlbums.ts');
  const {
    validateTrackLicense,
    validateTrackForPublish,
    isTrackEligibleForReadingMode,
  } = await loadTSModule('src/types/music.ts');

  assert.equal(PUBLISHED_ALBUMS.length, 20);
  assert.equal(PUBLISHED_ALBUM_TRACKS.length, 131);

  const albumTrackIds = new Set();
  for (const album of PUBLISHED_ALBUMS) {
    assert.ok(album.coverArtUrl.endsWith('.webp'), `Album cover must be WebP: ${album.coverArtUrl}`);
    const coverPath = path.join(PUBLIC_DIR, album.coverArtUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(coverPath), `Missing album cover on disk: ${coverPath}`);
    const coverStat = fs.statSync(coverPath);
    assert.ok(coverStat.size > 1000 && coverStat.size < 150 * 1024, `Unexpected album cover size: ${coverStat.size}`);
    for (const id of album.trackIds) albumTrackIds.add(id);
  }
  assert.equal(albumTrackIds.size, 131);

  for (const track of PUBLISHED_ALBUM_TRACKS) {
    const mp3Rel = (track.audioVariants?.standard?.mp3 || '').replace(/^\/+/, '');
    assert.ok(mp3Rel.length > 0, `Missing MP3 URL for ${track.id}`);
    const mp3Path = path.join(PUBLIC_DIR, mp3Rel);
    assert.ok(fs.existsSync(mp3Path), `Missing MP3 on disk: ${mp3Path}`);
    assert.ok(fs.statSync(mp3Path).size > 500 * 1024, `MP3 too small: ${mp3Path}`);

    assert.ok(track.coverArtUrl.endsWith('.webp'), `Track cover must be WebP: ${track.coverArtUrl}`);
    assert.ok(
      track.hasLyrics === true && Array.isArray(track.lyricsDevanagari) && track.lyricsDevanagari.filter((l) => String(l || '').trim().length > 0).length >= 3,
      `Track missing complete lyricsDevanagari (>=3 lines): ${track.slug}`
    );
    const trackCoverPath = path.join(PUBLIC_DIR, track.coverArtUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(trackCoverPath), `Missing track cover on disk: ${trackCoverPath}`);
    assert.ok(fs.statSync(trackCoverPath).size < 150 * 1024, `Track cover exceeds 150 KB: ${trackCoverPath}`);

    const licenseCheck = validateTrackLicense(track);
    assert.equal(licenseCheck.valid, true, `License failed for ${track.id}: ${licenseCheck.reason}`);

    const publishCheck = validateTrackForPublish(track);
    assert.equal(publishCheck.valid, true, `Publish failed for ${track.id}: ${publishCheck.errors.join(', ')}`);

    assert.equal(track.containsAiVocals, true, `Track must disclose AI vocals: ${track.id}`);
    assert.ok(track.aiVocalApprovedBy && track.aiVocalDisclosureLabel, `Missing AI disclosure metadata: ${track.id}`);
    assert.equal(isTrackEligibleForReadingMode(track).eligible, false, `Vocal track must fail closed in reading mode: ${track.id}`);
  }
});

test('padMusicBridge maps sacred pad slugs and granthas to published studio tracks', async () => {
  const { getPublishedTracksForPad } = await loadTSModule('src/audio/padMusicBridge.ts');

  const karniMatches = getPublishedTracksForPad('karni-kar-le-hari-gun-ga-le-ek-din-dhokhe-mein-lut-jay');
  assert.ok(karniMatches.length >= 2, `Expected multiple Karni Kar Lai versions, got ${karniMatches.length}`);
  assert.ok(karniMatches.some((t) => t.id === 'vrind-album-gehe-radha'));
  assert.ok(karniMatches.some((t) => t.id === 'vrind-album-karni-kar-lai'));

  const banshiMatches = getPublishedTracksForPad('banshi-jamuna-pe-baaj-rahi-re-lal');
  assert.ok(banshiMatches.some((t) => t.id === 'vrind-album-bansi-jamuna-pe'));

  const chandrasakhiMatches = getPublishedTracksForPad(undefined, 'chandrasakhi-padavali');
  assert.ok(chandrasakhiMatches.length >= 1);

  const meeraMatches = getPublishedTracksForPad('mere-girdhar-gupal-dusro-na-koi');
  assert.ok(meeraMatches.some((t) => t.id === 'vrind-album-meera-tulsidas-bhakti-dhara'));

  const kelimalMatches = getPublishedTracksForPad('jyonhijyonhi-tum-raakhat-ho');
  assert.ok(kelimalMatches.some((t) => t.id === 'vrind-album-haridas-sahaj-jori-samaj'));

  const vyasMatches = getPublishedTracksForPad('shriradha-pyari-ke-charanaravind-seetal-sukhdaai-shri-hariram-vyas-vyas-vani-purvardh-57');
  assert.ok(vyasMatches.some((t) => t.id === 'vrind-album-hariram-vyas-charanaravind-samaj'));
});

test('musicEngine honors explicit listeningSession for vocal album tracks on reader surface while preserving reading mode fallback', async () => {
  installAudioDomStubs();
  const { musicEngine } = await loadTSModule('src/audio/musicEngine.ts');
  const { isTrackEligibleForReadingMode } = await loadTSModule('src/types/music.ts');

  // Switch context to a reading surface
  await musicEngine.applyContentContext({
    surface: 'padavali',
    granthaId: 'chandrasakhi-padavali',
    padId: 'karni-kar-le-hari-gun-ga-le-ek-din-dhokhe-mein-lut-jay',
  });

  // Explicit studio listening session on reader surface keeps the chosen vocal album track
  await musicEngine.playTrack('vrind-album-karni-kar-lai', {
    userInitiated: true,
    listeningSession: true,
  });
  let snap = musicEngine.getSnapshot();
  assert.equal(snap.currentTrack?.id, 'vrind-album-karni-kar-lai');
  assert.equal(snap.isPlaying, true);

  // Without listeningSession on reader surface, ambient autoplay rules fall back to instrumental reading bed
  await musicEngine.playTrack('vrind-album-karni-kar-lai', {
    userInitiated: false,
    listeningSession: false,
  });
  snap = musicEngine.getSnapshot();
  assert.notEqual(snap.currentTrack?.id, 'vrind-album-karni-kar-lai');
  assert.equal(isTrackEligibleForReadingMode(snap.currentTrack).eligible, true);

  musicEngine.stop();
});
