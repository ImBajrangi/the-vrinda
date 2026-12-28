import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  POSTER_STYLES,
  VIDEO_MOODS,
  analyzeImagePalette,
  masterImageToPlate,
  buildPosterHtml,
  parseSrt,
  serializeSrt,
  autoComposeFromInput,
  buildStudioRecipe,
  probeImageDims,
} from '../../scripts/video-studio/studio-core.mjs';

test('studio-core: all 7 living poster styles render with Devanagari matra-safe padding and custom overrides', () => {
  assert.equal(POSTER_STYLES.length, 7);
  assert.ok(VIDEO_MOODS.length >= 9);

  for (const st of POSTER_STYLES) {
    const html = buildPosterHtml(
      {
        slug: 'test-track',
        style: st.id,
        heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-temple-arch-devotion.webp',
        thumbnailLine1: 'ज़े-हाल-ए-मिस्कीं',
        thumbnailLine2: 'मकुन तग़ाफ़ुल',
        thumbnailSubline: 'अमीर ख़ुसरो • राग यमन',
        overrides: { fontL2: 'Noto Serif Devanagari', sizeL2: 96, textAlign: 'left', offsetY: -12 },
      },
      'http://127.0.0.1:4321'
    );
    assert.ok(html.includes('ज़े-हाल-ए-मिस्कीं'), `${st.id} includes line 1`);
    assert.ok(html.includes('मकुन तग़ाफ़ुल'), `${st.id} includes line 2`);
    assert.ok(html.includes('वृन्दोपनिषद्'), `${st.id} includes Hindi brand`);
    if (html.includes('-webkit-background-clip:text')) {
      assert.ok(html.includes('padding:36px'), `${st.id} preserves >=36px top matra padding`);
    }
  }
});

test('studio-core: auto-palette analysis & 1920x1080 WebP plate mastering work for any raw picture size', () => {
  const sampleImg = path.resolve('public/assets/albums/album-prem-mehfil.webp');
  assert.ok(fs.existsSync(sampleImg), 'sample album artwork exists');

  const analysis = analyzeImagePalette(sampleImg);
  assert.ok(analysis.width > 0 && analysis.height > 0);
  assert.match(analysis.autoGradHex, /^#[0-9A-F]{6}$/);
  assert.equal(analysis.swatches.length, 5);
  assert.ok(POSTER_STYLES.some((s) => s.id === analysis.recommendedStyle));

  const tmpOut = path.join(os.tmpdir(), `vrind-studio-test-${Date.now()}.webp`);
  try {
    const res = masterImageToPlate({
      inputPath: sampleImg,
      outputPath: tmpOut,
      heroSide: 'right',
      gradHex: analysis.autoGradHex,
      gradAlpha: 0.9,
      featherRatio: 0.36,
    });
    assert.ok(fs.existsSync(tmpOut));
    assert.ok(res.kb > 10);
    const dims = probeImageDims(tmpOut);
    assert.equal(dims.w, 1920);
    assert.equal(dims.h, 1080);
  } finally {
    try { fs.unlinkSync(tmpOut); } catch {}
  }
});

test('studio-core: SRT parse/serialize round-trip, auto-compose & buildStudioRecipe invariants', () => {
  const cues = [
    { startSec: 11.32, endSec: 17.5, devanagari: 'ज़े-हाल-ए-मिस्कीं मकुन तग़ाफ़ुल\nदुराय नैनाँ बनाए बतियाँ।' },
    { startSec: 18.1, endSec: 25.4, devanagari: 'सखी पिया को जो मैं न देखूँ\nतो कैसे काटूँ अँधेरी रतियाँ॥' },
  ];
  const srt = serializeSrt(cues);
  const parsed = parseSrt(srt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].startSec, 11.32);
  assert.equal(parsed[1].devanagari, cues[1].devanagari);

  const composed = autoComposeFromInput({
    title: 'दिल-ए-नादाँ तुझे हुआ क्या है',
    artist: 'मिर्ज़ा ग़ालिब',
    raga: 'भीमपलासी',
  });
  assert.ok(composed.line1.length > 0 && composed.line2.length > 0);
  assert.ok(composed.seo.title.length <= 96);
  assert.ok(composed.seo.tags.length <= 450);

  const recipe = buildStudioRecipe({
    slug: 'test-studio',
    titleDevanagari: 'दिल-ए-नादाँ',
    artist: 'मिर्ज़ा ग़ालिब',
    raga: 'भीमपलासी',
    mood: 'mehfil_shama',
    audioDurationSec: 120,
    cues: parsed,
    captionStyle: { fontSizePx: 64, side: 'center-bottom', singAlongSweep: true },
  });
  assert.equal(recipe.specs.width, 1920);
  assert.equal(recipe.specs.height, 1080);
  assert.equal(recipe.captionStyle.side, 'center-bottom');
  assert.equal(recipe.captionStyle.fontSizePx, 64);
  assert.equal(recipe.cues.length, 2);
});
