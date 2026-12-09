import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  renderVersePosterSvg,
  renderEmbedHtml,
  renderEmbedScript,
} from '../../functions/seoPosterAndEmbed.ts';

test('renderVersePosterSvg emits 1200x800 Devanagari SVG with watermark & Darshan image', () => {
  const svg = renderVersePosterSvg({
    slug: 'joee-joee-pyaro-kare',
    title: 'जोई जोई प्यारो करै',
    romanTitle: 'Joee Joee Pyaro Kare',
    author: 'श्री हित हरिवंश महाप्रभु',
    granthaId: 'hit-chaurasi',
    granthaLabel: 'श्री हित चौरासी',
    ragName: 'विभास',
    verseLines: [
      'जोई जोई प्यारो करै सोई मोहि भावै।',
      'भावै मोहि जोई सोई सोई करै प्यारे ॥',
    ],
    darshanUrl: 'https://bhav.vrindopnishad.in/assets/darshan/radhavallabh-peacock.webp',
    darshanLabel: 'राधावल्लभ',
    canonicalUrl: 'https://bhav.vrindopnishad.in/pad/joee-joee-pyaro-kare',
    posterUrl: 'https://bhav.vrindopnishad.in/poster/pad/joee-joee-pyaro-kare',
  });

  assert.match(svg, /viewBox="0 0 1200 800"/);
  assert.match(svg, /जोई जोई प्यारो करै सोई मोहि भावै।/);
  assert.match(svg, /\(राग विभास\)/);
  assert.match(svg, /BHAV\.VRINDOPNISHAD\.IN/);
  assert.match(svg, /radhavallabh-peacock\.webp/);
});

test('renderEmbedHtml & renderEmbedScript include canonical dofollow attribution & postMessage resize', () => {
  const html = renderEmbedHtml(
    {
      slug: 'joee-joee-pyaro-kare',
      title: 'जोई जोई प्यारो करै',
      romanTitle: 'Joee Joee Pyaro Kare',
      author: 'श्री हित हरिवंश महाप्रभु',
      granthaId: 'hit-chaurasi',
      granthaLabel: 'श्री हित चौरासी',
      ragName: 'विभास',
      verseLines: ['जोई जोई प्यारो करै सोई मोहि भावै।'],
      darshanUrl: 'https://bhav.vrindopnishad.in/assets/darshan/radhavallabh-peacock.webp',
      darshanLabel: 'राधावल्लभ',
      canonicalUrl: 'https://bhav.vrindopnishad.in/pad/joee-joee-pyaro-kare',
      posterUrl: 'https://bhav.vrindopnishad.in/poster/pad/joee-joee-pyaro-kare',
    },
    'dark'
  );

  assert.match(html, /href="https:\/\/bhav\.vrindopnishad\.in\/pad\/joee-joee-pyaro-kare"/);
  assert.match(html, /vrind-embed-resize/);
  assert.match(html, /#140F0A/);

  const js = renderEmbedScript();
  assert.match(js, /data-vrind-pad/);
  assert.match(js, /vrind-embed-resize/);
});

test('CiteAndEmbedModal does not use backdrop-blur and supports all citation formats', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/CiteAndEmbedModal.tsx'),
    'utf-8'
  );
  assert.equal(/backdrop-blur/.test(src), false);
  assert.match(src, /\{\{cite web/);
  assert.match(src, /APA \(7th Edition\)/);
  assert.match(src, /MLA \(9th Edition\)/);
  assert.match(src, /Chicago Style/);
});
