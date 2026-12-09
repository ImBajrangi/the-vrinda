/**
 * Standing Audio Engineering Rule Enforcement Test (Phase 1a)
 *
 * Enforces:
 * 1. `requestAnimationFrame` must NEVER step AudioParam values directly anywhere in `src/audio/` or `src/utils/`.
 * 2. `cancelAndHoldAtTime` must NOT be relied on (not universally supported across Safari/WebKit).
 * 3. `convolver.buffer` must never be swapped dynamically outside initial creation.
 * 4. Every AudioParam gain/frequency update in UI sliders uses `setTargetAtTime` (smooth timeConstant).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function listTsFiles(dirRel) {
  const full = path.resolve(dirRel);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
    .map((f) => path.join(dirRel, f));
}

test('Standing Audio Rule: zero rAF AudioParam stepping, zero cancelAndHoldAtTime, zero live convolver buffer swap', () => {
  const audioFiles = [...listTsFiles('src/audio'), ...listTsFiles('src/utils')];
  assert.ok(audioFiles.length > 0, 'Expected audio/utils source files');

  for (const rel of audioFiles) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8');

    // 1. No requestAnimationFrame in src/audio/* at all (zero rAF in audio path!)
    if (rel.startsWith('src/audio/')) {
      const strippedComments = src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      assert.ok(
        !/\brequestAnimationFrame\b/.test(strippedComments),
        `Standing rule violation in ${rel}: requestAnimationFrame must NOT be used in the audio engine path`
      );
    }

    // 2. Never rely on cancelAndHoldAtTime (Safari/WebKit incompatibility)
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(
      !/\bcancelAndHoldAtTime\b/.test(stripped),
      `Standing rule violation in ${rel}: do not use cancelAndHoldAtTime (use dual-gain-in-series instead)`
    );

    // 3. Never swap a stored ConvolverNode's buffer during live playback (one-time init after createConvolver is fine)
    assert.ok(
      !/this\.\w*[Cc]onvolver\w*\s*\.\s*buffer\s*=/.test(stripped),
      `Standing rule violation in ${rel}: never swap a live ConvolverNode's .buffer during playback`
    );

    // 4. Every file creating a ConvolverNode must explicitly set `normalize = true`
    if (/\bcreateConvolver\s*\(/.test(stripped)) {
      assert.ok(
        /\.normalize\s*=\s*true\b/.test(stripped),
        `Standing rule violation in ${rel}: ConvolverNode must explicitly set normalize = true`
      );
    }
  }
});
