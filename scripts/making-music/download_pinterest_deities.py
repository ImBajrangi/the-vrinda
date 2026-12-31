#!/usr/bin/env python3
"""
Download, deduplicate, and WebP-compress all Pinterest deity images from
scratch/making-music/assets/pinterest-deities/pinterest_raw_catalog.json.
Builds manifest.json + visual contact sheets per category.
"""
import hashlib
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BASE = Path('/Users/sakhi/code/vrindopnisad/scratch/making-music/assets/pinterest-deities')
CATALOG = BASE / 'pinterest_raw_catalog.json'
MANIFEST = BASE / 'manifest.json'
SHEETS = BASE / 'contact-sheets'
CWEBP = '/opt/homebrew/bin/cwebp' if Path('/opt/homebrew/bin/cwebp').exists() else 'cwebp'
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
ALLOWED_CATS = {'krishna', 'radha_krishna', 'ram', 'shiva', 'saint_or_devotee', 'other_deity'}
# Allow overriding via env INCLUDE_NON_DEITY=1 if ever wanted
INCLUDE_NON_DEITY = os.environ.get('INCLUDE_NON_DEITY') == '1'


def candidate_urls(item):
    urls = []
    seen = set()

    def add(u):
        if u and u.startswith('https://i.pinimg.com/') and u not in seen:
            seen.add(u)
            urls.append(u)

    orig = item.get('originals_candidate') or ''
    best = item.get('best_url') or ''
    add(orig)
    add(best)
    m = re.search(r'i\.pinimg\.com/(?:originals|\d+x)/([0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f]+)\.(jpg|jpeg|png|webp|gif)', orig or best, re.I)
    if m:
        stem = m.group(1)
        for ext in ('jpg', 'png', 'webp', 'jpeg'):
            add(f'https://i.pinimg.com/originals/{stem}.{ext}')
        for sz in ('1200x', '736x', '564x'):
            for ext in (m.group(2).lower(), 'jpg', 'png', 'webp'):
                add(f'https://i.pinimg.com/{sz}/{stem}.{ext}')
    return urls


def fetch_bytes(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Referer': 'https://in.pinterest.com/'})
    with urllib.request.urlopen(req, timeout=18) as resp:
        ctype = (resp.headers.get('Content-Type') or '').lower()
        data = resp.read()
        if resp.status == 200 and len(data) >= 4096 and ('image/' in ctype or ctype == 'application/octet-stream'):
            return data, ctype
    raise ValueError('not valid image')


def probe_dims(fp):
    try:
        out = subprocess.check_output(
            ['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', str(fp)],
            stderr=subprocess.DEVNULL,
            timeout=10,
        ).decode().strip()
        w, h = map(int, out.split('x')[:2])
        return w, h
    except Exception:
        return 0, 0


def to_webp(raw_bytes, ext_hint, dst_webp):
    if ext_hint == 'webp' and raw_bytes[:4] == b'RIFF' and b'WEBP' in raw_bytes[8:16]:
        # Re-check via ffprobe; keep intact unless huge (>1.2MB)
        dst_webp.write_bytes(raw_bytes)
        w, h = probe_dims(dst_webp)
        if w > 0 and h > 0:
            return w, h
        dst_webp.unlink(missing_ok=True)
    with tempfile.NamedTemporaryFile(suffix=f'.{ext_hint}', delete=False) as tf:
        tf.write(raw_bytes)
        tmp_in = Path(tf.name)
    tmp_png = None
    try:
        res = subprocess.run([CWEBP, '-quiet', '-q', '86', '-m', '4', str(tmp_in), '-o', str(dst_webp)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if res.returncode != 0 or not dst_webp.exists() or dst_webp.stat().st_size < 1024:
            tmp_png = tmp_in.with_suffix('.conv.png')
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(tmp_in), '-frames:v', '1', str(tmp_png)], check=True)
            subprocess.run([CWEBP, '-quiet', '-q', '86', '-m', '4', str(tmp_png), '-o', str(dst_webp)], check=True)
        return probe_dims(dst_webp)
    finally:
        tmp_in.unlink(missing_ok=True)
        if tmp_png:
            tmp_png.unlink(missing_ok=True)


def process_item(item):
    cat = item.get('category') or 'krishna'
    if cat not in ALLOWED_CATS and not INCLUDE_NON_DEITY:
        return {'status': 'skipped_non_deity', 'item': item}
    urls = candidate_urls(item)
    if not urls:
        return {'status': 'no_url', 'item': item}
    raw_bytes = None
    used_url = None
    for u in urls:
        try:
            b, _ = fetch_bytes(u)
            raw_bytes = b
            used_url = u
            break
        except Exception:
            continue
    if raw_bytes is None:
        return {'status': 'failed_download', 'item': item, 'tried': urls[:3]}
    sha = hashlib.sha256(raw_bytes).hexdigest()
    ext_hint = used_url.rsplit('.', 1)[-1].split('?')[0].lower()
    if ext_hint not in ('jpg', 'jpeg', 'png', 'webp', 'gif'):
        ext_hint = 'jpg'
    folder = BASE / cat
    folder.mkdir(parents=True, exist_ok=True)
    pin_id = re.sub(r'[^0-9A-Za-z_-]', '', str(item.get('pin_id') or sha[:12]))
    dst = folder / f'{cat}_{pin_id}_{sha[:8]}.webp'
    try:
        w, h = to_webp(raw_bytes, ext_hint, dst)
        if w < 150 or h < 150:
            dst.unlink(missing_ok=True)
            return {'status': 'too_small', 'item': item, 'dims': f'{w}x{h}'}
    except Exception as e:
        dst.unlink(missing_ok=True)
        return {'status': 'convert_error', 'item': item, 'error': str(e)}
    aspect = 'landscape' if w > h * 1.12 else ('portrait' if h > w * 1.12 else 'square')
    return {
        'status': 'ok',
        'sha256': sha,
        'pin_id': item.get('pin_id'),
        'category': cat,
        'source': item.get('source'),
        'title': item.get('title', ''),
        'is_wallpaper_hint': bool(item.get('is_wallpaper_hint')),
        'source_url_used': used_url,
        'is_original': '/originals/' in used_url,
        'width': w,
        'height': h,
        'aspect': aspect,
        'bytes': dst.stat().st_size,
        'file': str(dst.relative_to(Path('/Users/sakhi/code/vrindopnisad'))),
    }


def make_contact_sheet(records, out_webp, title_text, max_items=36, cols=6):
    if not records:
        return
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return
    sample = records[:max_items]
    tw, th = 220, 260
    rows = (len(sample) + cols - 1) // cols
    canvas = Image.new('RGB', (cols * tw + 24, rows * th + 54), (16, 14, 18))
    draw = ImageDraw.Draw(canvas)
    draw.text((16, 16), f'{title_text} (showing {len(sample)} of {len(records)})', fill=(246, 224, 174))
    for i, rec in enumerate(sample):
        r, c = divmod(i, cols)
        x0, y0 = 12 + c * tw, 44 + r * th
        fp = Path('/Users/sakhi/code/vrindopnisad') / rec['file']
        try:
            im = Image.open(fp).convert('RGB')
            im.thumbnail((tw - 10, th - 28))
            ox = x0 + (tw - 10 - im.width) // 2 + 5
            oy = y0 + (th - 28 - im.height) // 2 + 4
            canvas.paste(im, (ox, oy))
        except Exception:
            pass
        lbl = f"{rec['width']}x{rec['height']} {'O' if rec['is_original'] else 'R'}"
        draw.text((x0 + 8, y0 + th - 20), lbl, fill=(210, 200, 186))
    SHEETS.mkdir(parents=True, exist_ok=True)
    tmp = out_webp.with_suffix('.tmp.png')
    canvas.save(tmp)
    subprocess.run([CWEBP, '-quiet', '-q', '84', str(tmp), '-o', str(out_webp)], check=True)
    tmp.unlink(missing_ok=True)


def main():
    catalog = json.loads(CATALOG.read_text())
    print(f'Catalog loaded: {len(catalog)} entries')
    ok_records = []
    seen_sha = set()
    stats = Counter()
    failed = []
    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(process_item, it): it for it in catalog}
        done = 0
        for fut in as_completed(futs):
            done += 1
            res = fut.result()
            st = res['status']
            if st == 'ok':
                if res['sha256'] in seen_sha:
                    # remove duplicate content file
                    (Path('/Users/sakhi/code/vrindopnisad') / res['file']).unlink(missing_ok=True)
                    stats['dedup_sha256'] += 1
                else:
                    seen_sha.add(res['sha256'])
                    ok_records.append(res)
                    stats['saved_ok'] += 1
            else:
                stats[st] += 1
                if st in ('failed_download', 'convert_error', 'too_small'):
                    failed.append(res)
            if done % 60 == 0 or done == len(catalog):
                print(f'  progress: {done}/{len(catalog)} | ok={stats["saved_ok"]} dedup={stats["dedup_sha256"]} fail={stats["failed_download"]}')

    # Sort deterministic by category, source, width*height desc
    ok_records.sort(key=lambda r: (r['category'], r['source'] or '', -(r['width'] * r['height'])))
    total_mb = sum(r['bytes'] for r in ok_records) / (1024 * 1024)
    summary = {
        'total_catalog': len(catalog),
        'total_saved_unique_webp': len(ok_records),
        'total_mb': round(total_mb, 2),
        'stats': dict(stats),
        'by_category': dict(Counter(r['category'] for r in ok_records)),
        'by_source': dict(Counter(r['source'] for r in ok_records)),
        'by_aspect': dict(Counter(r['aspect'] for r in ok_records)),
        'originals_count': sum(1 for r in ok_records if r['is_original']),
        'records': ok_records,
        'failed_count': len(failed),
    }
    MANIFEST.write_text(json.dumps(summary, ensure_ascii=False, indent=2))
    print('=== DONE ===')
    print(f'Saved unique WebP: {len(ok_records)} ({total_mb:.2f} MB) | originals: {summary["originals_count"]}')
    print('By category:', summary['by_category'])
    print('By aspect:', summary['by_aspect'])
    print('Stats:', summary['stats'])

    # Contact sheets (for fast visual audit)
    make_contact_sheet([r for r in ok_records if r['category'] == 'krishna'], SHEETS / 'krishna_sheet.webp', 'Krishna', max_items=36, cols=6)
    make_contact_sheet([r for r in ok_records if r['category'] == 'radha_krishna'], SHEETS / 'radha_krishna_sheet.webp', 'Radha Krishna', max_items=36, cols=6)
    make_contact_sheet([r for r in ok_records if r['category'] == 'ram'], SHEETS / 'ram_sheet.webp', 'Lord Ram', max_items=36, cols=6)
    make_contact_sheet([r for r in ok_records if r['category'] == 'shiva'], SHEETS / 'shiva_sheet.webp', 'Lord Shiva', max_items=36, cols=6)
    print('Contact sheets written ->', SHEETS)


if __name__ == '__main__':
    main()
