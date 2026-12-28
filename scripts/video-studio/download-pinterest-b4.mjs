import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-raw-b4');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PINS = [
  { id: 'b4-01-braj-holi-gulal', url: 'https://i.pinimg.com/originals/1c/4d/41/1c4d41df1bc720b9ca93e4e2c8fea583.jpg', category: 'holi', mood: 'warm' },
  { id: 'b4-02-dev-das-maharaj', url: 'https://i.pinimg.com/originals/b0/be/81/b0be814c47dd73147f02c55b3b7f88ea.png', category: 'sant', mood: 'warm' },
  { id: 'b4-03-radha-baba-saffron', url: 'https://i.pinimg.com/originals/16/a4/d8/16a4d8e9ed9ff18a24e1136a79f3254a.jpg', category: 'sant', mood: 'warm' },
  { id: 'b4-04-agradas-ji-portrait', url: 'https://i.pinimg.com/originals/d4/79/2f/d4792f09dded5ef66c4b0e0b02777e5c.jpg', category: 'sant', mood: 'dark' },
  { id: 'b4-05-chaitanya-sunset-boat', url: 'https://i.pinimg.com/originals/e1/06/7a/e1067a2e21fc4f896efc5eaa1d84f094.png', category: 'sant', mood: 'warm' },
  { id: 'b4-06-rasik-sant-yamuna-moon', url: 'https://i.pinimg.com/originals/ae/f1/9e/aef19ef81c2c47e5f19a66b252eadb86.jpg', category: 'sant', mood: 'dark' },
  { id: 'b4-07-premanand-lotus-pond', url: 'https://i.pinimg.com/originals/97/4d/31/974d31f6fb64649537340306cfdd4fed.png', category: 'sant', mood: 'warm' },
  { id: 'b4-08-hit-sewak-indigo', url: 'https://i.pinimg.com/originals/05/b7/2f/05b72f4e9a9184d2fb4998f7968bf3f0.jpg', category: 'sant', mood: 'dark' },
  { id: 'b4-09-ram-squirrel-moonriver', url: 'https://i.pinimg.com/originals/4c/89/2f/4c892f0258f8bf32a0abeab453f72d92.jpg', category: 'yamuna', mood: 'dawn' },
  { id: 'b4-10-krishna-flute-twilight-river', url: 'https://i.pinimg.com/originals/97/20/d2/9720d2880335ba2ddfcd40f317357754.jpg', category: 'yamuna', mood: 'warm' },
  { id: 'b4-11-yugal-lotus-pond-swans', url: 'https://i.pinimg.com/originals/93/6b/b7/936bb76fb17c8508c402654067631751.jpg', category: 'yamuna', mood: 'warm' },
  { id: 'b4-12-bal-krishna-emerald-lotus', url: 'https://i.pinimg.com/originals/63/27/c4/6327c419ddc859309faf3f984d0782b3.jpg', category: 'yamuna', mood: 'dark' },
  { id: 'b4-13-lotus-feet-vrindavan-cows', url: 'https://i.pinimg.com/originals/71/49/f0/7149f0292088857d1b1716cb804004f8.jpg', category: 'giriraj', mood: 'dawn' },
  { id: 'b4-14-krishna-giriraj-peak-flute', url: 'https://i.pinimg.com/originals/15/1c/26/151c26a82ad5974ab6b4232a68516ef5.jpg', category: 'giriraj', mood: 'dawn' },
  { id: 'b4-15-krishna-radha-crimson-sari', url: 'https://i.pinimg.com/originals/01/e7/70/01e7705a36203d472df67dd9b4b7b0c6.jpg', category: 'yugal', mood: 'warm' },
  { id: 'b4-16-yugal-floral-jhula-forest', url: 'https://i.pinimg.com/originals/ad/94/80/ad9480aba387d5ac34c4da6b2473e230.jpg', category: 'yugal', mood: 'monsoon' },
  { id: 'b4-17-yugal-hands-gold-blossoms', url: 'https://i.pinimg.com/originals/9e/2a/bf/9e2abf2c75af6f5ed40ffa4ca71abd96.jpg', category: 'yugal', mood: 'warm' },
  { id: 'b4-18-yugal-ink-arch-flute', url: 'https://i.pinimg.com/originals/83/05/c8/8305c8c809838aeaa78b16bc5bfccc29.jpg', category: 'yugal', mood: 'dark' },
  { id: 'b4-19-pichwai-pink-lotus-flute', url: 'https://i.pinimg.com/originals/f5/44/62/f54462231efd8b8170f03f00e2a042f6.jpg', category: 'yugal', mood: 'dawn' },
  { id: 'b4-20-yashoda-bal-courtyard', url: 'https://i.pinimg.com/originals/96/a8/1e/96a81e21e1447093b3700ead4e1399c5.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-21-devotee-shivling-beam', url: 'https://i.pinimg.com/originals/0d/55/bd/0d55bd4dff76ef4bed0d773ca5632bcf.jpg', category: 'mandir', mood: 'dark' },
  { id: 'b4-22-krishna-white-lotus-glow', url: 'https://i.pinimg.com/originals/fe/dd/1b/fedd1b07f432e51e02c309328c8953c4.jpg', category: 'mandir', mood: 'dark' },
  { id: 'b4-23-radha-sandstone-garden-arch', url: 'https://i.pinimg.com/originals/43/15/f8/4315f8f190a25cc78d9ba845501ea3fe.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-24-krishna-flute-cows-courtyard', url: 'https://i.pinimg.com/originals/9a/e8/b1/9ae8b10b28090e8b3401d20173c1464c.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-25-vishnu-sudarshan-halo', url: 'https://i.pinimg.com/originals/43/aa/e4/43aae467a7bd0f710ab8ecb7b718cd90.webp', category: 'mandir', mood: 'dark' },
  { id: 'b4-26-narasimha-hanuman-steps', url: 'https://i.pinimg.com/originals/2a/7d/fb/2a7dfbd97abe28874a2645fa01c9d03a.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-27-golden-dusk-yugal-darshan', url: 'https://i.pinimg.com/originals/8d/89/6e/8d896e9a161ee512003abbb866aaa93f.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-28-vrindavan-shrine-hanuman', url: 'https://i.pinimg.com/originals/0b/79/46/0b7946fa0cd845114c912e45f8461a7c.jpg', category: 'mandir', mood: 'monsoon' },
  { id: 'b4-29-krishna-palace-balcony-river', url: 'https://i.pinimg.com/originals/76/5a/82/765a82ad109bae3b6b11b878d04525ee.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-30-calf-kissing-lotus-feet', url: 'https://i.pinimg.com/originals/86/52/af/8652af544debc7f752463dc8add2dac8.jpg', category: 'mandir', mood: 'warm' },
  { id: 'b4-31-shiva-floral-mountain-peak', url: 'https://i.pinimg.com/originals/35/65/76/356576dff426eeeffc26918dd5cc44ff.jpg', category: 'nature', mood: 'dawn' },
  { id: 'b4-32-devotee-kadamba-river', url: 'https://i.pinimg.com/originals/9f/96/8f/9f968f19d3bca889174690ed678847c1.jpg', category: 'nature', mood: 'monsoon' },
  { id: 'b4-33-vishnu-garuda-dawn-sky', url: 'https://i.pinimg.com/originals/73/6c/a9/736ca9ddccc5a8362a30b6fcc645cf4e.jpg', category: 'nature', mood: 'dawn' },
  { id: 'b4-34-krishna-kadamba-parrot', url: 'https://i.pinimg.com/originals/e4/17/8b/e4178b9448827f59f2e58903373174da.jpg', category: 'nature', mood: 'monsoon' },
  { id: 'b4-35-bal-krishna-surabhi-cow', url: 'https://i.pinimg.com/originals/bd/3a/e6/bd3ae66f764b044308ffdf7e19443f8c.jpg', category: 'nature', mood: 'warm' },
  { id: 'b4-36-watercolor-krishna-peacock', url: 'https://i.pinimg.com/originals/ee/1f/64/ee1f6453377825f707600bf5c2c581ee.jpg', category: 'nature', mood: 'dawn' },
  { id: 'b4-37-krishna-sunlit-grove-cows', url: 'https://i.pinimg.com/originals/3c/3f/d3/3c3fd349e2cf783e4eacba84db274e56.jpg', category: 'nature', mood: 'warm' },
  { id: 'b4-38-sunbeam-cow-little-krishna', url: 'https://i.pinimg.com/originals/ef/31/9d/ef319de0023d4b7b838e9adeb6ad5d71.jpg', category: 'nature', mood: 'dawn' },
  { id: 'b4-39-oil-krishna-friends-meadow', url: 'https://i.pinimg.com/originals/8c/b7/4b/8cb74b57a04743170613bf20f5f6a0de.jpg', category: 'nature', mood: 'warm' },
  { id: 'b4-40-krishna-nuzzling-calf', url: 'https://i.pinimg.com/originals/8a/d9/b3/8ad9b3baf44e1f03aefe6c9ebca7efe6.jpg', category: 'nature', mood: 'dawn' },
  { id: 'b4-41-shiva-ganesha-moon-night', url: 'https://i.pinimg.com/originals/2d/bb/6b/2dbb6bd5d03239eb8edd6671805ce596.jpg', category: 'nature', mood: 'dark' },
  { id: 'b4-42-krishna-conch-misty-foliage', url: 'https://i.pinimg.com/originals/dd/c2/4a/ddc24ad88144d4143603b86c035879dc.jpg', category: 'nature', mood: 'monsoon' },
  { id: 'b4-43-balarama-krishna-gold-glow', url: 'https://i.pinimg.com/originals/14/97/1e/14971e17f40a525222b5d03c2a5fb507.jpg', category: 'nature', mood: 'warm' },
  { id: 'b4-44-nimai-ananta-sesha-night', url: 'https://i.pinimg.com/originals/4a/40/8b/4a408b806666227d51bdbd725c7bf67e.jpg', category: 'nature', mood: 'dark' },
  { id: 'b4-45-bal-krishna-dancing-monkeys', url: 'https://i.pinimg.com/originals/34/14/a8/3414a86421bcf068fcfa10ebe6e4a0ac.jpg', category: 'nature', mood: 'warm' },
];

// Hash all existing raw pins from B1-B3 so zero duplicates slip in
const seenHashes = new Set();
for (const d of ['pinterest-raw', 'pinterest-raw-b2', 'pinterest-raw-b3']) {
  const full = path.join(ROOT, 'scratch/production-videos/assets', d);
  if (!fs.existsSync(full)) continue;
  for (const f of fs.readdirSync(full)) {
    const p = path.join(full, f);
    if (fs.statSync(p).isFile() && fs.statSync(p).size > 1000) {
      seenHashes.add(crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex'));
    }
  }
}

async function downloadOne(pin) {
  const ext = path.extname(new URL(pin.url).pathname) || '.jpg';
  const out = path.join(OUT_DIR, `${pin.id}${ext}`);
  try {
    const res = await fetch(pin.url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { ...pin, status: `HTTP_${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 15000) return { ...pin, status: 'TOO_SMALL', bytes: buf.length };
    const md5 = crypto.createHash('md5').update(buf).digest('hex');
    if (seenHashes.has(md5)) return { ...pin, status: 'DUPLICATE_HASH' };
    seenHashes.add(md5);
    fs.writeFileSync(out, buf);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out], { encoding: 'utf8' }).trim();
    const [w, h] = probe.split(',').map(Number);
    if (!w || !h || Math.max(w, h) < 800) {
      fs.unlinkSync(out);
      return { ...pin, status: `LOW_RES_${w}x${h}` };
    }
    return { ...pin, status: 'OK', file: path.basename(out), abs: out, w, h, kb: Math.round(buf.length / 1024) };
  } catch (e) {
    return { ...pin, status: 'ERR', err: String(e.message || e).slice(0, 60) };
  }
}

// Fetch in batches of 8
const results = [];
for (let i = 0; i < PINS.length; i += 8) {
  const chunk = await Promise.all(PINS.slice(i, i + 8).map(downloadOne));
  results.push(...chunk);
}
const ok = results.filter(r => r.status === 'OK');
const bad = results.filter(r => r.status !== 'OK');
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ ok, bad }, null, 2));
console.log(`Downloaded OK: ${ok.length}/${PINS.length} | Dropped: ${bad.length}`);
if (bad.length) console.log('Dropped:', bad.map(b => `${b.id}:${b.status}`).join(', '));
for (const r of ok) console.log(`  OK ${r.id}  ${r.w}x${r.h}  ${r.kb}KB  [${r.category}/${r.mood}]`);
