import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

test('omnichannel pack builder generates valid, lint-clean 6-platform packs for all published tracks', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/omnichannel/build-omnichannel-pack.mjs')], { cwd: ROOT });

  const jsonPath = path.join(ROOT, 'scratch/omnichannel/omnichannel-pack.json');
  const csvPath = path.join(ROOT, 'scratch/omnichannel/omnichannel-calendar.csv');
  const htmlPath = path.join(ROOT, 'scratch/omnichannel/omnichannel-command-center.html');

  assert.ok(fs.existsSync(jsonPath));
  assert.ok(fs.existsSync(csvPath));
  assert.ok(fs.existsSync(htmlPath));

  const pack = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  assert.ok(pack.albumCount >= 18);
  assert.ok(pack.trackCount >= 114);
  assert.equal(pack.items.length, pack.trackCount);

  const forbidden = ['flow music', 'lyria', 'suno ai', 'suno.com', 'cfut_', 'hf_', 'vrindopnishad.com'];
  for (const item of pack.items) {
    assert.ok(item.youtubeLong.title.length > 0 && item.youtubeLong.title.length <= 100);
    assert.ok(item.youtubeLong.tags.length > 0 && item.youtubeLong.tags.length <= 500);
    assert.ok(item.youtubeShort.title.length <= 100);
    assert.ok(item.instagramReel.caption.length <= 2200);
    assert.equal(item.instagramCarousel.slides.length, 5);
    assert.ok(item.facebook.firstComment.includes('bhav.vrindopnishad.in'));
    assert.ok(['Yes', 'No'].includes(item.aiSynthetic));
    const blob = JSON.stringify(item).toLowerCase();
    for (const tok of forbidden) {
      assert.equal(blob.includes(tok), false, `Forbidden token ${tok} leaked in ${item.slug}`);
    }
  }
});
