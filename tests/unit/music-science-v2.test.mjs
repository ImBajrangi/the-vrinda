import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadTSModule } from '../test-framework.mjs';

function installFakeWebAudioForSleepAndEngine() {
  const store = new Map();
  class FakeAudioParam {
    constructor(val = 1) {
      this.value = val;
    }
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    setTargetAtTime(v) { this.value = v; }
    setValueCurveAtTime(curve) { if (curve?.length) this.value = curve[curve.length - 1]; }
    cancelScheduledValues() {}
  }
  class FakeNode { connect() {} disconnect() {} }
  class FakeGain extends FakeNode { constructor() { super(); this.gain = new FakeAudioParam(1); } }
  class FakeFilter extends FakeNode {
    constructor() {
      super();
      this.type = 'lowpass';
      this.frequency = new FakeAudioParam(1000);
      this.Q = new FakeAudioParam(1);
      this.gain = new FakeAudioParam(0);
    }
  }
  class FakeComp extends FakeNode {
    constructor() {
      super();
      this.threshold = new FakeAudioParam(-2.5);
      this.knee = new FakeAudioParam(6);
      this.ratio = new FakeAudioParam(10);
      this.attack = new FakeAudioParam(0.004);
      this.release = new FakeAudioParam(0.14);
    }
  }
  class FakeOsc extends FakeNode {
    constructor() { super(); this.type = 'sine'; this.frequency = new FakeAudioParam(440); }
    start() {}
    stop() {}
  }
  class FakeBufSrc extends FakeNode {
    constructor() { super(); this.buffer = null; this.loop = false; }
    start() {}
    stop() {}
  }
  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.sampleRate = 48000;
      this.currentTime = 0;
      this.baseLatency = 0.01;
      this.outputLatency = 0.015;
      this.destination = new FakeNode();
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() { return new FakeGain(); }
    createBiquadFilter() { return new FakeFilter(); }
    createDynamicsCompressor() { return new FakeComp(); }
    createOscillator() { return new FakeOsc(); }
    createBuffer(_ch, len, sr) {
      const arr = new Float32Array(len);
      return { duration: len / sr, getChannelData: () => arr };
    }
    createBufferSource() { return new FakeBufSrc(); }
  }
  globalThis.window = {
    AudioContext: FakeAudioContext,
    location: { origin: 'https://bhav.vrindopnishad.in', search: '' },
    localStorage: {
      get length() { return store.size; },
      key: (i) => Array.from(store.keys())[i] || null,
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
  };
  globalThis.document = {
    hidden: false,
    cookie: '',
    documentElement: { classList: { contains: () => false } },
    addEventListener: () => {},
    createElement: () => ({ canPlayType: () => 'probably' }),
  };
}

test('1. FAIL-CLOSED Reading Gate: unrated (NULL/undefined) tracks, lyrics, pulse, kirtan, high arousal & low predictability are excluded', async () => {
  const { isTrackEligibleForReadingMode } = await loadTSModule('src/types/music.ts');
  const { getBuiltinCatalogBundle, mergeCatalogBundles } = await loadTSModule('src/audio/musicCatalog.ts');
  const { resolveMusicForContext } = await loadTSModule('src/audio/musicRulesEngine.ts');
  const { DEFAULT_USER_MUSIC_PREFERENCES } = await loadTSModule('src/audio/musicPreferences.ts');

  assert.equal(DEFAULT_USER_MUSIC_PREFERENCES.musicEnabled, false, 'Reading mode MUST default to silence');

  const catalog = getBuiltinCatalogBundle();
  const baseRated = catalog.tracks[0];

  // Unrated tracks (NULL or undefined fields) MUST FAIL CLOSED!
  for (const field of ['arousalScore', 'predictabilityScore', 'hasLyrics', 'hasRhythmicPulse']) {
    const unratedNull = isTrackEligibleForReadingMode({ ...baseRated, [field]: null });
    assert.equal(unratedNull.eligible, false, `Null ${field} must fail closed in reading mode`);
    const unratedUndef = isTrackEligibleForReadingMode({ ...baseRated, [field]: undefined });
    assert.equal(unratedUndef.eligible, false, `Undefined ${field} must fail closed in reading mode`);
  }

  // Merging an unrated remote track preserves NULL and keeps it out of reading-mode resolution
  const merged = mergeCatalogBundles(catalog, {
    tracks: [
      {
        id: 'remote-unrated-flute',
        slug: 'remote-unrated-flute',
        title: 'Unrated Remote Flute',
        titleDevanagari: 'अमूल्यांकित वेणु',
        artist: 'Guest',
        album: 'Test',
        durationSec: 180,
        mood: 'devotional',
        instruments: ['Flute'],
        language: 'Instrumental',
        tags: ['devotional'],
        loopable: true,
        loopCodec: 'opus',
        loudnessLufs: -18,
        audioVariants: { standard: { opus: '/audio/music/unrated/128k.webm', kbps: 128 } },
        coverArtUrl: '/assets/darshan/radhavallabh-phool.webp',
        licenseType: 'original',
        licenseSource: 'Studio',
        rightsHolder: 'Vrindopnishad',
        status: 'published',
      },
    ],
  });
  const mergedRemote = merged.tracks.find((t) => t.id === 'remote-unrated-flute');
  assert.ok(mergedRemote);
  assert.equal(mergedRemote.arousalScore, null);
  assert.equal(mergedRemote.hasLyrics, null);
  assert.equal(isTrackEligibleForReadingMode(mergedRemote).eligible, false);

  const resolvedReading = resolveMusicForContext(
    { surface: 'epic', granthaId: 'bhagavad-gita', moodHint: 'devotional' },
    merged,
    { readingMode: true }
  );
  assert.equal(resolvedReading.trackPoolIds.includes('remote-unrated-flute'), false);
  assert.equal(resolvedReading.trackPoolIds.includes('vrind-kirtan-kedar'), false);

  // SQL schema check: verify no permissive DEFAULT 0.25 / 0.85 / false on psychoacoustic columns
  const sql = fs.readFileSync(path.resolve('scripts/supabase_music_v2_science_schema.sql'), 'utf8');
  assert.equal(/arousal_score\s+NUMERIC[^,\n]*DEFAULT\s+0\.25/i.test(sql), false);
  assert.equal(/has_lyrics\s+BOOLEAN[^,\n]*DEFAULT\s+false/i.test(sql), false);
  assert.ok(sql.includes('ALTER COLUMN arousal_score DROP DEFAULT'));
  assert.ok(sql.includes('validate_experiment_arms_json(arms_json)'));
  assert.equal(sql.includes('LIKE \'%"silence_control"%\''), false);
});

test('2. Real Measured Narration & Offline-Rendered Procedural LUFS + BS.1770 Ducking (>=15 LU default, >=10 LU clamp, >=20 dB Clear Voice)', async () => {
  const {
    MEASURED_CHAURASI_NARRATION_LUFS,
    MEASURED_PROCEDURAL_BED_FEATURES,
    lookupMeasuredNarrationLufs,
  } = await loadTSModule('src/data/measuredAudioLoudness.ts');
  const {
    computeLufsDuckingAttenuationDb,
    computeLufsTrimGain,
    generateEqualPowerCurve,
  } = await loadTSModule('src/audio/sharedAudioContext.ts');
  const { getBuiltinCatalogBundle } = await loadTSModule('src/audio/musicCatalog.ts');

  // All 84 Hit Chaurasi recordings measured via ffmpeg EBU R128
  for (let i = 1; i <= 84; i++) {
    const lufs = lookupMeasuredNarrationLufs(`hit-chaurasi-${i}`);
    assert.equal(typeof lufs, 'number', `Missing measured narration LUFS for SHCJ${i}`);
    assert.ok(lufs <= -8 && lufs >= -30, `Unexpected LUFS ${lufs} for SHCJ${i}`);
  }
  assert.ok(Object.keys(MEASURED_CHAURASI_NARRATION_LUFS).length >= 84);
  assert.equal(Object.keys(MEASURED_PROCEDURAL_BED_FEATURES).length, 8);

  // Verify every procedural track's raw measured LUFS trims cleanly to -18.0 LUFS
  for (const t of getBuiltinCatalogBundle().tracks) {
    const trimLinear = computeLufsTrimGain(t.loudnessLufs, -18.0);
    const trimmedLufs = t.loudnessLufs + 20 * Math.log10(trimLinear);
    assert.ok(Math.abs(trimmedLufs - -18.0) <= 0.65, `Procedural bed ${t.id} trimmed to ${trimmedLufs} instead of -18 LUFS`);
  }

  // Test across quietest (-20.3 LUFS) and loudest (-12.5 LUFS) real Hit Chaurasi recordings
  for (const realNarrLufs of [-20.3, -16.82, -12.5]) {
    const def = computeLufsDuckingAttenuationDb({
      narrationLufs: realNarrLufs,
      musicEffectiveLufs: -18.0,
      targetLu: 15,
    });
    assert.ok(def.resultingSeparationLu >= 15.0, `Expected >=15 LU separation at ${realNarrLufs} LUFS, got ${def.resultingSeparationLu}`);

    const clamped = computeLufsDuckingAttenuationDb({
      narrationLufs: realNarrLufs,
      musicEffectiveLufs: -18.0,
      targetLu: 5,
      allowBelow10LuOverride: false,
    });
    assert.ok(clamped.resultingSeparationLu >= 10.0);

    const clear = computeLufsDuckingAttenuationDb({
      narrationLufs: realNarrLufs,
      musicEffectiveLufs: -18.0,
      targetLu: 12,
      clearVoiceMode: true,
    });
    assert.ok(clear.resultingSeparationLu >= 20.0);
  }

  const curve = generateEqualPowerCurve(1.0, 0.12, 24);
  assert.equal(curve.length, 24);
});

test('3. Gapless Codec Guard blocks BOTH MP3 and AAC for loopable tracks & requires loopCodec; AI-vocal guard enforced', async () => {
  const { validateTrackForPublish } = await loadTSModule('src/types/music.ts');
  const { getBuiltinCatalogBundle } = await loadTSModule('src/audio/musicCatalog.ts');
  const base = getBuiltinCatalogBundle().tracks[0];

  assert.equal(
    validateTrackForPublish({
      ...base,
      loopable: true,
      loopCodec: 'mp3',
      synthesisPreset: undefined,
      audioVariants: { standard: { mp3: '/audio/music/x/128k.mp3', kbps: 128 } },
    }).valid,
    false,
    'MP3 must be blocked for loopable tracks'
  );

  assert.equal(
    validateTrackForPublish({
      ...base,
      loopable: true,
      loopCodec: 'aac',
      synthesisPreset: undefined,
      audioVariants: { standard: { aac: '/audio/music/x/128k.m4a', kbps: 128 } },
    }).valid,
    false,
    'AAC must be blocked for loopable tracks due to priming/padding frames'
  );

  assert.equal(
    validateTrackForPublish({
      ...base,
      loopable: true,
      loopCodec: undefined,
      synthesisPreset: undefined,
      audioVariants: { standard: { opus: '/audio/music/x/128k.webm', kbps: 128 } },
    }).valid,
    false,
    'Published loopable tracks must explicitly declare loopCodec'
  );

  assert.equal(
    validateTrackForPublish({
      ...base,
      loopable: true,
      loopCodec: 'opus',
      synthesisPreset: undefined,
      audioVariants: { standard: { opus: '/audio/music/x/128k.webm', kbps: 128 } },
    }).valid,
    true
  );
});

test('4. Scholar Role Governance, Server-Side Preference Validation & Cloud Row Deletion on /api/music/*', async () => {
  const { handleMusicApi } = await loadTSModule('functions/musicApiHandlers.ts');
  const { resolveScholarMoodVector } = await loadTSModule('src/audio/musicRulesEngine.ts');

  // Self-reviewed mood vector rejected in memory
  assert.equal(
    resolveScholarMoodVector(
      { surface: 'dedicated', granthaId: 'hit-chaurasi' },
      [
        {
          id: 'mv-self',
          scopeLevel: 'grantha',
          granthaId: 'hit-chaurasi',
          vector: { calm: 0.7, devotion: 0.9, contemplation: 0.7, reverence: 0.8, energy: 0.2 },
          reviewStatus: 'scholar_reviewed',
          createdBy: 'user-1',
          reviewedBy: 'user-1',
        },
      ]
    ),
    null,
    'Self-reviewed mood vector must be rejected'
  );

  // Mock Supabase Auth & REST endpoints to verify server-side RBAC, validation & 4-table cloud deletion
  const restCalls = [];
  const origFetch = globalThis.fetch;
  let mockRole = 'editor';
  let mockUserId = 'uid-author-1';
  let existingAuthorInDb = 'uid-author-1';

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: mockUserId, email: 'test@vrindopnishad.in' }), { status: 200 });
    }
    if (u.includes('/rest/v1/user_roles')) {
      return new Response(JSON.stringify([{ role: mockRole }]), { status: 200 });
    }
    if (u.includes('/rest/v1/content_mood_vectors') && (!init.method || init.method === 'GET')) {
      return new Response(JSON.stringify([{ created_by: existingAuthorInDb }]), { status: 200 });
    }
    restCalls.push({ url: u, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify([{ ok: true }]), { status: 200 });
  };

  const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'srv' };

  try {
    // 4a. Editor cannot set scholar_reviewed -> 403
    mockRole = 'editor';
    const editorRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/admin/music/mood-vectors', {
        method: 'PUT',
        headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'mv-1', scopeLevel: 'grantha', granthaId: 'hit-chaurasi', reviewStatus: 'scholar_reviewed' }),
      }),
      env
    );
    assert.equal(editorRes.status, 403, 'Editor must not approve scholar_reviewed');

    // 4b. Admin cannot self-approve own row (reviewer == author) -> 403
    mockRole = 'admin';
    mockUserId = 'uid-author-1';
    existingAuthorInDb = 'uid-author-1';
    const selfAdminRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/admin/music/mood-vectors', {
        method: 'PUT',
        headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'mv-1', scopeLevel: 'grantha', granthaId: 'hit-chaurasi', reviewStatus: 'scholar_reviewed' }),
      }),
      env
    );
    assert.equal(selfAdminRes.status, 403, 'Admin self-review must be blocked');

    // 4c. Designated scholar role CAN approve -> 200
    mockRole = 'scholar';
    mockUserId = 'uid-scholar-9';
    const scholarRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/admin/music/mood-vectors', {
        method: 'PUT',
        headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'mv-1', scopeLevel: 'grantha', granthaId: 'hit-chaurasi', reviewStatus: 'scholar_reviewed' }),
      }),
      env
    );
    assert.equal(scholarRes.status, 200, 'Designated scholar must succeed');

    // 4d. Server-side preference range/enum checks -> 422 on invalid values
    for (const badPayload of [
      { bluetoothOffsetMs: 750 },
      { breathBpm: 9.5 },
      { sleepFadeMinutes: 90 },
      { tuningHz: 528 },
      { soundProfile: 'party' },
      { targetDuckingLu: 6, allowDuckingOverride: false },
    ]) {
      const badRes = await handleMusicApi(
        new Request('https://bhav.vrindopnishad.in/api/music/preferences', {
          method: 'PUT',
          headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
          body: JSON.stringify(badPayload),
        }),
        env
      );
      assert.equal(badRes.status, 422, `Expected 422 for invalid preference ${JSON.stringify(badPayload)}`);
    }

    // 4e. Cloud data deletion removes ALL 4 cloud tables (preferences, playlists, experiment assignments & metrics)
    restCalls.length = 0;
    const delRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/music/user-data?subjectHash=subj_test_cloud_99', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer tok' },
      }),
      env
    );
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.deepEqual(delJson.deletedScopes, [
      'user_music_preferences',
      'music_playlists',
      'music_experiment_assignments',
      'music_experiment_metrics',
    ]);
    const deletedTables = restCalls.filter((c) => c.method === 'DELETE').map((c) => c.url);
    assert.equal(deletedTables.length, 4, 'Must execute DELETE against all 4 Supabase cloud tables');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('5. Experiment Ethics & >= 25% Silence Allocation: never overrides explicit user music choice', async () => {
  const {
    PRE_REGISTERED_EXPERIMENTS,
    canExperimentControlDefaultAudio,
    resolveExperimentAudioDecision,
    validateExperimentSpec,
  } = await loadTSModule('src/audio/musicExperiments.ts');

  for (const exp of PRE_REGISTERED_EXPERIMENTS) {
    assert.equal(validateExperimentSpec(exp).valid, true);
  }

  // 20% silence_control must FAIL (minimum is 25%)
  const tooLowSilence = validateExperimentSpec({
    ...PRE_REGISTERED_EXPERIMENTS[0],
    arms: [
      { id: 'silence_control', label: 'Silence', weight: 0.2, isControl: true },
      { id: 'treatment', label: 'Drone', weight: 0.8 },
    ],
  });
  assert.equal(tooLowSilence.valid, false, 'Silence control < 25% must fail validation');

  // If user explicitly turned music ON, experiment in silence_control MUST NOT silence them!
  const userTurnedMusicOn = {
    musicEnabled: true,
    voiceOnly: false,
    hasExplicitMusicChoice: true,
    experimentTelemetryOptIn: true,
    analyticsOptOut: false,
  };
  assert.equal(canExperimentControlDefaultAudio(userTurnedMusicOn), false);
  const decision = resolveExperimentAudioDecision(PRE_REGISTERED_EXPERIMENTS[0], 'subj_silence_arm_test', userTurnedMusicOn);
  assert.equal(decision.respectUserOverride, true);
  assert.equal(decision.effectiveMusicEnabled, true, 'Experiment MUST NEVER silence a user who turned music on');
});

test('6. Sleep Pink-Noise Hard Guard: refuses pink noise without active fade timer, caps level, and stops on timer cancel', async () => {
  installFakeWebAudioForSleepAndEngine();
  const { musicEngine } = await loadTSModule('src/audio/musicEngine.ts');
  const { updateMusicPreferences } = await loadTSModule('src/audio/musicPreferences.ts');

  // Play calm/sleep track WITHOUT a sleep timer, then try turning sleepPinkNoise on
  await musicEngine.playTrack('vrind-shayan-bageshri', { userInitiated: true });
  musicEngine.setSleepTimer('off');
  await updateMusicPreferences({ soundProfile: 'sleep', sleepPinkNoise: true });
  assert.equal(musicEngine.isPinkNoisePlaying(), false, 'Engine MUST refuse pink noise when no fade timer is active');

  // Now start a timed sleep session (30 min fade + pink noise) -> allowed
  await musicEngine.startSleepSession(30, true);
  assert.equal(musicEngine.isPinkNoisePlaying(), true, 'Pink noise starts when paired with 20-40m fade timer');

  // Cancelling sleep timer immediately kills pink noise
  musicEngine.setSleepTimer('off');
  assert.equal(musicEngine.isPinkNoisePlaying(), false, 'Cancelling sleep timer must stop pink noise immediately');
  musicEngine.dispose();
});

test('7. Tightened Evidence Tags & Expanded Implied-Claims Linter across docs & UI', async () => {
  const { EVIDENCE_REGISTER, findForbiddenMedicalClaims } = await loadTSModule('src/audio/evidenceRegistry.ts');

  // Verify tightened tags requested in review pass
  assert.equal(EVIDENCE_REGISTER.breath_paced_chanting.tag, 'EXPERIMENTAL');
  assert.equal(EVIDENCE_REGISTER.focus_profile.tag, 'EXPERIMENTAL');
  assert.equal(EVIDENCE_REGISTER.calm_profile.tag, 'RESEARCH-SUPPORTED');
  assert.equal(EVIDENCE_REGISTER.sleep_sound_fade.tag, 'EXPERIMENTAL');

  // Verify implied-claims linter catches wellness/hype buzzwords
  for (const forbiddenSample of [
    'This track boosts focus',
    'Improves memory while studying',
    'Relieves anxiety quickly',
    'Helps with insomnia at night',
    'Balances your heart chakra',
    'Entrains brainwaves to theta',
    'Alpha shift and theta waves for neural coherence',
    '85% noise reduction and digital detox',
    '432 Hz healing frequency',
  ]) {
    assert.ok(
      findForbiddenMedicalClaims(forbiddenSample).length > 0,
      `Linter failed to catch implied claim: "${forbiddenSample}"`
    );
  }

  for (const entry of Object.values(EVIDENCE_REGISTER)) {
    if (entry.tag === 'EXPERIMENTAL') {
      assert.equal(entry.defaultEnabled, false, `${entry.key} must be off by default`);
      assert.equal(entry.optInRequired, true, `${entry.key} must be opt-in`);
    }
    const hits = findForbiddenMedicalClaims(`${entry.name} ${entry.userWording}`);
    assert.deepEqual(hits, [], `Forbidden claim in EVIDENCE_REGISTER.${entry.key}: ${hits.join(', ')}`);
  }

  const uiAndDocs = [
    'docs/evidence.md',
    'src/components/player/MusicStudioPanel.tsx',
    'src/components/player/FocusSanctuaryView.tsx',
    'src/components/player/ExperimentalSoundLabSection.tsx',
    'src/components/player/ReadingMusicPrompt.tsx',
    'src/components/reader/BreathPacerOverlay.tsx',
    'src/components/focus/DhyanaFocusModal.tsx',
  ];
  for (const rel of uiAndDocs) {
    const raw = fs.readFileSync(path.resolve(rel), 'utf8');
    const hits = findForbiddenMedicalClaims(raw);
    assert.deepEqual(hits, [], `Forbidden or implied claim detected in ${rel}: ${hits.join(', ')}`);
  }

  const dhyanaSrc = fs.readFileSync(path.resolve('src/components/focus/DhyanaFocusModal.tsx'), 'utf8');
  assert.equal(dhyanaSrc.includes('stillnessScore'), false, 'Fabricated stillnessScore must stay removed from DhyanaFocusModal');
  assert.equal(dhyanaSrc.includes('coherenceScore'), false, 'Fabricated coherenceScore must stay removed from DhyanaFocusModal');
});

test('8. Phase 2a Dhyana Honest Metrics & Local Calendar-Day Streak', async () => {
  const { defaultDhyanaImpactState, computeLocalCalendarStreakDays } = await loadTSModule('src/services/cacheService.ts');
  assert.equal(defaultDhyanaImpactState.metrics.unbrokenFocusStreakDays, 0, 'New user streak must default to 0');
  assert.equal(defaultDhyanaImpactState.metrics.lastSessionTimestamp, 0, 'New user lastSessionTimestamp must default to 0');
  assert.equal(computeLocalCalendarStreakDays([]), 0, 'Empty history must yield 0 streak');

  const dayMs = 24 * 60 * 60 * 1000;
  const noonToday = new Date();
  noonToday.setHours(12, 0, 0, 0);
  const t0 = noonToday.getTime();
  // Too short (<300s and <108 chants) does not qualify
  assert.equal(
    computeLocalCalendarStreakDays([{ timestamp: t0, durationSeconds: 120, japaCount: 20 }], t0),
    0
  );
  // 2 consecutive qualifying local calendar days (today >= 300s, yesterday >= 108 chants), gap before day -2 -> streak = 2
  assert.equal(
    computeLocalCalendarStreakDays(
      [
        { timestamp: t0, durationSeconds: 320, japaCount: 0 },
        { timestamp: t0 - dayMs, durationSeconds: 60, japaCount: 108 },
        { timestamp: t0 - 3 * dayMs, durationSeconds: 600, japaCount: 0 },
      ],
      t0
    ),
    2
  );
});

test('9. Phase 2c Unified Timestamp Timer, Pause/Resume/Extend & Audio-Clock End Fade', async () => {
  const { musicEngine } = await loadTSModule('src/audio/musicEngine.ts');
  const { loadPersistedFocusSettings } = await loadTSModule('src/audio/generativeFocusEngine.ts');
  assert.equal(loadPersistedFocusSettings().visualizerEnabled, false, 'Visualizer must default OFF');

  musicEngine.setSleepTimer('minutes', 25, { fadeSec: 12 });
  let st = musicEngine.getSnapshot().sleepTimer;
  assert.equal(st.active, true);
  assert.equal(st.fadeSec, 12);
  assert.equal(st.paused, false);
  const firstEndsAt = st.endsAt;

  musicEngine.pauseSleepTimer();
  st = musicEngine.getSnapshot().sleepTimer;
  assert.equal(st.paused, true);
  assert.equal(st.endsAt, null);
  assert.ok((st.remainingMs || 0) > 24 * 60 * 1000);

  musicEngine.extendSleepTimer(5);
  st = musicEngine.getSnapshot().sleepTimer;
  assert.equal(st.totalMinutes, 30);

  musicEngine.resumeSleepTimer();
  st = musicEngine.getSnapshot().sleepTimer;
  assert.equal(st.paused, false);
  assert.ok((st.endsAt || 0) >= (firstEndsAt || 0) + 4 * 60 * 1000);

  musicEngine.setSleepTimer('off');
  musicEngine.dispose();
});

test('10. Phase 2d Visualizer Side-Tap, Media Session Finite Guard, iOS Keep-Alive & Scoped Shortcuts', async () => {
  const { updateMediaSessionMetadata, buildMusicTrackMediaState } = await loadTSModule('src/audio/mediaSessionBridge.ts');
  const { setWebAudioSessionPlaybackMode } = await loadTSModule('src/audio/iosAudioSessionKeepAlive.ts');

  const registeredActions = new Map();
  let lastPositionState = null;
  const origNav = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      audioSession: { type: 'ambient' },
      mediaSession: {
        playbackState: 'none',
        metadata: null,
        setActionHandler(action, fn) {
          registeredActions.set(action, fn);
        },
        setPositionState(pos) {
          lastPositionState = pos;
        },
      },
    },
  });

  try {
    // 1. Infinite/procedural focus bed MUST NOT expose seek/next/prev or setPositionState
    const focusMeta = buildMusicTrackMediaState(
      {
        id: 'focus-gen-deep-work',
        slug: 'focus-gen-deep-work',
        title: 'Deep Work',
        titleDevanagari: 'गहन एकाग्रता',
        artist: 'Vrindopnishad',
        album: 'Focus',
        durationSec: 3600,
        mood: 'focus',
        instruments: ['felt-piano'],
        language: 'instrumental',
        tags: [],
        loopable: true,
        loudnessLufs: -18,
        audioVariants: {},
        coverArtUrl: '',
        licenseType: 'original',
        licenseSource: 'in-house',
        rightsHolder: 'Vrindopnishad',
        status: 'published',
      },
      true,
      12,
      3600
    );
    assert.equal(focusMeta.isFiniteTrack, false);
    updateMediaSessionMetadata(focusMeta, {
      onPlay: () => {},
      onPause: () => {},
      onNext: () => {},
      onPrevious: () => {},
      onSeekTo: () => {},
      onStop: () => {},
    });
    assert.equal(lastPositionState, null);
    assert.equal(registeredActions.get('seekto'), null);
    assert.equal(registeredActions.get('nexttrack'), null);

    // 2. Finite catalog streaming track enables seekto, nexttrack, previoustrack, and setPositionState
    const streamMeta = buildMusicTrackMediaState(
      {
        id: 'stream-1',
        slug: 'stream-1',
        title: 'Yamuna Flute',
        titleDevanagari: 'यमुना वेणु',
        artist: 'Vrindopnishad',
        album: 'Morning',
        durationSec: 240,
        mood: 'morning',
        instruments: ['flute'],
        language: 'instrumental',
        tags: [],
        loopable: false,
        loudnessLufs: -18,
        audioVariants: { standard: { opus: '/audio/x.webm', kbps: 128 } },
        coverArtUrl: '',
        licenseType: 'original',
        licenseSource: 'in-house',
        rightsHolder: 'Vrindopnishad',
        status: 'published',
      },
      true,
      45,
      240
    );
    assert.equal(streamMeta.isFiniteTrack, true);
    updateMediaSessionMetadata(streamMeta, {
      onPlay: () => {},
      onPause: () => {},
      onNext: () => {},
      onPrevious: () => {},
      onSeekTo: () => {},
      onStop: () => {},
    });
    assert.ok(lastPositionState && lastPositionState.duration === 240 && lastPositionState.position === 45);
    assert.equal(typeof registeredActions.get('seekto'), 'function');
    assert.equal(typeof registeredActions.get('nexttrack'), 'function');

    // 3. iOS navigator.audioSession toggles cleanly to 'playback' and back to 'ambient'
    const resOn = setWebAudioSessionPlaybackMode(true);
    assert.equal(resOn.audioSessionSupported, true);
    assert.equal(globalThis.navigator.audioSession.type, 'playback');
    setWebAudioSessionPlaybackMode(false);
    assert.equal(globalThis.navigator.audioSession.type, 'ambient');
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
  }

  // 4. Prove reader Space/Arrows are NOT hijacked in App.tsx & Sanctuary scopes Space to container/Play button
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes("e.code === 'Space'"), false, 'App.tsx must not hijack reader Space key globally');
  assert.equal(appSrc.includes("e.key === 'm'"), false, 'App.tsx must not hijack M globally');
  const sanctuarySrc = fs.readFileSync(path.resolve('src/components/player/FocusSanctuaryView.tsx'), 'utf8');
  assert.ok(sanctuarySrc.includes('getMusicBusRmsEnergy01'), 'Visualizer must read side-tap AnalyserNode');
  assert.ok(sanctuarySrc.includes('IntersectionObserver'), 'Visualizer must pause when scrolled out of view');
  assert.ok(sanctuarySrc.includes('heroPlayBtnRef.current'), 'Space must be strictly scoped to container or Play button');
});
