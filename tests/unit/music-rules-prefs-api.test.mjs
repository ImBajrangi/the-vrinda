import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTSModule } from '../test-framework.mjs';

function installStorageMock() {
  const store = new Map();
  const listeners = new Map();
  const ls = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
  };
  globalThis.window = {
    localStorage: ls,
    location: { origin: 'https://bhav.vrindopnishad.in', search: '' },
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
  };
  globalThis.localStorage = ls;
  return { store, windowMock: globalThis.window };
}

test('musicRulesEngine enforces exact 9-tier precedence, sacred silence, raga affinity, Ashtayama prahar, and draft preview', async () => {
  const { getBuiltinCatalogBundle } = await loadTSModule('src/audio/musicCatalog.ts');
  const { resolveMusicForContext } = await loadTSModule('src/audio/musicRulesEngine.ts');

  const base = getBuiltinCatalogBundle();
  const catalog = {
    ...base,
    mappings: [
      ...base.mappings,
      {
        id: 'map-ch-gita-11',
        name: 'Bhagavad Gita Ch 11 Chapter Rule',
        scopeLevel: 'chapter',
        granthaId: 'bhagavad-gita',
        chapterId: 'bhagavad-gita-ch11',
        trackId: 'vrind-kirtan-kedar',
        isSilent: false,
        priority: 85,
        version: 1,
        status: 'published',
      },
      {
        id: 'map-stanza-gita-11-1-5',
        name: 'Gita Ch 11 Stanzas 1-5 Stanza Range',
        scopeLevel: 'stanza_range',
        granthaId: 'bhagavad-gita',
        chapterId: 'bhagavad-gita-ch11',
        stanzaStart: 1,
        stanzaEnd: 5,
        trackId: 'vrind-dhyana-malkauns',
        isSilent: false,
        priority: 90,
        version: 1,
        status: 'published',
      },
      {
        id: 'map-draft-test',
        name: 'Draft Override Preview Rule',
        scopeLevel: 'content_item',
        contentType: 'pad',
        contentId: 'test-draft-pad',
        trackId: 'vrind-shayan-bageshri',
        isSilent: false,
        priority: 99,
        version: 2,
        status: 'draft',
      },
    ],
  };

  // 1. Sacred silence beats everything (both legacy alias and canonical maa-gayatri slug)
  const silent = resolveMusicForContext(
    { surface: 'ritual', contentType: 'ritual', contentId: 'gayatri-mantra' },
    catalog
  );
  assert.equal(silent.isSilent, true);
  assert.equal(silent.source, 'silent_rule');
  const silentCanonical = resolveMusicForContext(
    { surface: 'ritual', contentType: 'ritual', contentId: 'maa-gayatri' },
    catalog
  );
  assert.equal(silentCanonical.isSilent, true);
  assert.equal(silentCanonical.source, 'silent_rule');

  // 2. Stanza range (stanzaIndex=2 -> stanza 3 inside 1..5) beats Chapter rule
  const stanzaHit = resolveMusicForContext(
    { surface: 'epic', granthaId: 'bhagavad-gita', chapterId: 'bhagavad-gita-ch11', stanzaIndex: 2 },
    catalog
  );
  assert.equal(stanzaHit.source, 'stanza_range');
  assert.equal(stanzaHit.trackId, 'vrind-dhyana-malkauns');

  // 3. Outside stanza range (stanzaIndex=10 -> stanza 11) falls back cleanly to Chapter rule
  const chapterHit = resolveMusicForContext(
    { surface: 'epic', granthaId: 'bhagavad-gita', chapterId: 'bhagavad-gita-ch11', stanzaIndex: 10 },
    catalog
  );
  assert.equal(chapterHit.source, 'chapter');
  assert.equal(chapterHit.trackId, 'vrind-kirtan-kedar');

  // 4. Grantha level
  const granthaHit = resolveMusicForContext(
    { surface: 'padavali', granthaId: 'hit-chaurasi' },
    catalog
  );
  assert.equal(granthaHit.source, 'grantha');
  assert.equal(granthaHit.trackId, 'vrind-nikunj-bilaval');

  // 5. Raga affinity when no specific grantha rule exists
  const ragaHit = resolveMusicForContext(
    { surface: 'padavali', granthaId: 'unmapped-grantha', raga: 'यमन कल्याण' },
    catalog
  );
  assert.equal(ragaHit.source, 'mood_raga_tag');
  assert.equal(ragaHit.trackId, 'vrind-sandhya-yaman');

  // 6. Time-of-day Ashtayama Prahar (Mangala at 04:30)
  const dawnDate = new Date(2026, 11, 8, 4, 30, 0);
  const praharHit = resolveMusicForContext(
    { surface: 'home' },
    catalog,
    { useTimeOfDay: true, now: dawnDate }
  );
  assert.equal(praharHit.source, 'prahar');
  assert.equal(praharHit.trackId, 'vrind-mangala-bhairav');

  // 7. Draft rules excluded by default, enabled when previewing drafts
  const noDraft = resolveMusicForContext(
    { surface: 'dedicated', contentType: 'pad', contentId: 'test-draft-pad' },
    catalog,
    { includeDrafts: false, useTimeOfDay: false }
  );
  assert.notEqual(noDraft.trackId, 'vrind-shayan-bageshri');

  const withDraft = resolveMusicForContext(
    { surface: 'dedicated', contentType: 'pad', contentId: 'test-draft-pad' },
    catalog,
    { includeDrafts: true, useTimeOfDay: false }
  );
  assert.equal(withDraft.source, 'content_item');
  assert.equal(withDraft.trackId, 'vrind-shayan-bageshri');
});

test('musicPreferences persists volumes, favorites, recents, user playlists, and cross-tab sync', async () => {
  const { store, windowMock } = installStorageMock();
  const prefsMod = await loadTSModule('src/audio/musicPreferences.ts');
  prefsMod.resetMusicPreferencesMemoryForTest();

  const updated = await prefsMod.updateMusicPreferences(
    { musicEnabled: true, musicVolume: 0.42, duckingDb: -20, crossfadeSec: 4 },
    { skipCloudSync: true }
  );
  assert.equal(updated.musicEnabled, true);
  assert.equal(updated.musicVolume, 0.42);
  assert.equal(updated.duckingDb, -20);
  assert.equal(updated.crossfadeSec, 4);

  const favOn = await prefsMod.toggleFavoriteTrack('vrind-mangala-bhairav');
  assert.equal(favOn.isFavorite, true);
  assert.ok(favOn.prefs.favoriteTrackIds.includes('vrind-mangala-bhairav'));

  const favOff = await prefsMod.toggleFavoriteTrack('vrind-mangala-bhairav');
  assert.equal(favOff.isFavorite, false);

  await prefsMod.recordRecentTrack('vrind-sandhya-yaman', 'sys-evening');
  assert.equal(prefsMod.getMusicPreferencesSync().lastTrackId, 'vrind-sandhya-yaman');
  assert.equal(prefsMod.getMusicPreferencesSync().recentTrackIds[0], 'vrind-sandhya-yaman');

  const pl = await prefsMod.createUserPlaylist('मेरा प्रातः पाठ', ['vrind-mangala-bhairav']);
  assert.equal(prefsMod.getMusicPreferencesSync().userPlaylists.length, 1);
  await prefsMod.addTrackToUserPlaylist(pl.id, 'vrind-nikunj-bilaval');
  assert.equal(prefsMod.getMusicPreferencesSync().userPlaylists[0].trackIds.length, 2);
  await prefsMod.deleteUserPlaylist(pl.id);
  assert.equal(prefsMod.getMusicPreferencesSync().userPlaylists.length, 0);

  // Cross-tab storage sync
  let notified = 0;
  const unsub = prefsMod.subscribeMusicPreferences(() => {
    notified += 1;
  });
  const remotePayload = JSON.stringify({ ...prefsMod.DEFAULT_USER_MUSIC_PREFERENCES, voiceOnly: true });
  store.set(prefsMod.MUSIC_PREFS_STORAGE_KEY, remotePayload);
  windowMock.dispatchEvent({ type: 'storage', key: prefsMod.MUSIC_PREFS_STORAGE_KEY, newValue: remotePayload });
  assert.ok(notified >= 1);
  assert.equal(prefsMod.getMusicPreferencesSync().voiceOnly, true);
  unsub();
});

test('musicApiHandlers enforces upload validation, consent-gated analytics, RBAC, and strict license guards', async () => {
  const { validateMusicUploadPayload, handleMusicApi } = await loadTSModule('functions/musicApiHandlers.ts');

  // Upload validation checks
  assert.equal(
    validateMusicUploadPayload({ kind: 'cover', contentType: 'image/png', sizeBytes: 50000, filename: 'a.png' }).ok,
    false
  );
  assert.equal(
    validateMusicUploadPayload({ kind: 'cover', contentType: 'image/webp', sizeBytes: 50000, filename: 'a.webp' }).ok,
    true
  );
  assert.equal(
    validateMusicUploadPayload({ kind: 'audio', contentType: 'audio/mpeg', sizeBytes: 30 * 1024 * 1024, filename: 'big.mp3' }).ok,
    false
  );
  assert.equal(
    validateMusicUploadPayload({ kind: 'audio', contentType: 'audio/webm', sizeBytes: 1024 * 1024, filename: 'dawn.webm' }).ok,
    true
  );

  // Public catalog returns licensed built-in tracks even when DB unreachable
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-admin', email: 'admin@vrindopnishad.in', app_metadata: { role: 'admin' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (s.includes('/rest/v1/user_roles')) {
      return new Response(JSON.stringify([{ role: 'admin' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const catRes = await handleMusicApi(new Request('https://bhav.vrindopnishad.in/api/music/catalog'), {});
    assert.equal(catRes.status, 200);
    const catJson = await catRes.json();
    assert.ok(catJson.tracks.length >= 8);

    // Draft preview denied without auth
    const draftDenied = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/music/catalog?preview=draft'),
      {}
    );
    assert.equal(draftDenied.status, 403);

    // Silent content resolution over API
    const resolveRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/music/resolve?contentType=ritual&contentId=gayatri-mantra'),
      {}
    );
    const resolveJson = await resolveRes.json();
    assert.equal(resolveJson.resolution.isSilent, true);

    // Analytics rejects events without explicit consent header
    const noConsentRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/music/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: [{ eventType: 'play', trackId: 'vrind-nikunj-bilaval', mode: 'reading' }] }),
      }),
      {}
    );
    const noConsentJson = await noConsentRes.json();
    assert.equal(noConsentJson.accepted, 0);

    // Unauthenticated admin request rejected 401
    const unauthAdmin = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/admin/music/tracks'),
      {}
    );
    assert.equal(unauthAdmin.status, 401);

    // Authenticated admin publishing track WITHOUT license metadata strictly rejected 422
    const unlicensedRes = await handleMusicApi(
      new Request('https://bhav.vrindopnishad.in/api/admin/music/tracks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-admin-jwt',
        },
        body: JSON.stringify({
          title: 'Unlicensed Track',
          artist: 'Unknown',
          status: 'published',
          licenseType: 'original',
          licenseSource: '',
          rightsHolder: '',
        }),
      }),
      {}
    );
    assert.equal(unlicensedRes.status, 422);
    const unlicensedJson = await unlicensedRes.json();
    assert.ok(unlicensedJson.missingFields.includes('rightsHolder'));
  } finally {
    globalThis.fetch = origFetch;
  }
});
