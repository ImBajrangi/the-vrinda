#!/usr/bin/env python3
"""
Making Music — Pure Naam Intro Animations Showcase Reel (1920x1080 @ 30fps, 30.0s).
Reuses intro.py's 3D embossed metallic-gold bevel + specular glint + warm stardust engine,
upgraded to obey ALL locked standards:
  - ONLY naam animations (zero lyrics, zero subtitles, zero pills, zero cutouts, zero clutter)
  - Mandatory sacred background picture alive on EVERY frame (zero empty black void, zero blue ovals)
  - Strict deity-to-background-to-SVG match (6 distinct deities × 6 distinct reveal animations)
  - Continuous smoothstep slow zoom (zero bounce) + smooth 0.55s cross-dissolves
  - BT.709 TV-range yuv420p + temporal grain + -14.0 LUFS / -1.0 dBTP 48kHz AAC audio
"""
import io
import math
import os
import subprocess
import time
import cairosvg
import numpy as np
from PIL import Image, ImageFilter

ROOT = '/Users/sakhi/code/vrindopnisad'
SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs'
BG_ROOT = os.path.join(ROOT, 'scratch/making-music/assets/backgrounds')
AUDIO_PATH = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a'
OUT_DIR = os.path.join(ROOT, 'scratch/making-music/video-proof')
OUT_MP4 = os.path.join(OUT_DIR, 'naam_intros_reel_16x9.mp4')

W, H = 1920, 1080
FPS = 30
SCENE_DUR = 5.0
XFADE = 0.55
SCENES = [
    # (svg_rel, bg_file, cx, cy, nw, mode, bg_zoom_start, bg_anchor_y, seed)
    ('shri_radha/shri_radha_1.svg',     'bg4k-prem-mandir.webp',          1170, 310, 680, 'swirl',    1.22, 0.20, 11),
    ('shri_krishna/shri_krishna_3.svg', 'bg-moonlit-krishna-lake.webp',    445, 390, 500, 'iris',     1.02, 0.45, 22),
    ('shri_shiv/shri_shiv_1.svg',       'bg4k-lord-shiva-1.webp',          475, 495, 640, 'ember',    1.02, 0.34, 33),
    ('shri_ram/shri_ram_1.svg',         'bg4k-ayodhya-mandir.webp',        370, 505, 530, 'curtain',  1.02, 0.50, 44),
    ('radhe_a/radhe_a_1.svg',           'bg5k-radha-krishna.webp',        1515, 520, 480, 'dustfall', 1.02, 0.50, 55),
    ('shri_harivansh/1_flute.svg',      'darshan-hq-07-55537389317.webp', 1470, 750, 580, 'sweep',    1.02, 0.26, 66),
]
TOTAL_DUR = SCENE_DUR * len(SCENES)  # 30.0s exact
TOTAL_FRAMES = int(TOTAL_DUR * FPS)


def ss(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def glide_out(x, k=5.0):
    x = np.clip(x, 0.0, 1.0)
    return (1.0 - np.exp(-k * x)) / (1.0 - math.exp(-k))


def gauss_fast(a, r):
    h, w = a.shape[:2]
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    small = im.resize((max(1, w // 4), max(1, h // 4)), Image.BOX).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(small.resize((w, h), Image.BICUBIC), np.float32)


def rgb(*c):
    return np.array(c, np.float32)


def build_embossed_gold(svg_path, target_w):
    """Exact embossed 3D metallic-gold bevel + warm outer glow derived from intro.py."""
    png_bytes = cairosvg.svg2png(url=svg_path, output_width=target_w * 2)
    alpha_src = Image.open(io.BytesIO(png_bytes)).getchannel('A')
    target_h = max(1, int(alpha_src.height * target_w / alpha_src.width))
    alpha_src = alpha_src.resize((target_w, target_h), Image.LANCZOS)

    pad = 64
    canvas = Image.new('L', (target_w + pad * 2, target_h + pad * 2), 0)
    canvas.paste(alpha_src, (pad, pad))
    al = np.asarray(canvas, np.float32) / 255.0

    hgt = np.asarray(canvas.filter(ImageFilter.GaussianBlur(3.4)), np.float32) / 255.0
    gy, gx = np.gradient(hgt * 9.5)
    n = np.stack([-gx, -gy, np.ones_like(gx)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6

    sh, sw = al.shape
    v = np.clip((np.arange(sh) - pad) / max(1.0, float(target_h)), 0.0, 1.0)
    stops = [0.0, 0.28, 0.50, 0.62, 1.0]
    cols = [(255, 246, 208), (248, 205, 106), (184, 122, 34), (236, 184, 82), (255, 228, 152)]
    ramp = np.stack([np.interp(v, stops, ch) for ch in zip(*cols)], axis=1).astype(np.float32)[:, None, :]

    ldir1 = rgb(-0.4, -0.7, 0.6)
    ldir1 /= np.linalg.norm(ldir1)
    ldir2 = rgb(-0.3, -0.55, 0.78)
    ldir2 /= np.linalg.norm(ldir2)
    diff = np.clip(n @ ldir1, 0.0, 1.0)[..., None]
    spec = (np.clip(n @ ldir2, 0.0, 1.0) ** 22)[..., None] * 125.0
    gold = np.clip(ramp * (0.58 + 0.62 * diff) + spec, 0, 255)

    glow = gauss_fast(al * 255.0, 7.0) / 255.0
    shadow = gauss_fast(al * 255.0, 5.5) / 255.0
    sxx = np.arange(sw, dtype=np.float32)[None, :] + (np.arange(sh, dtype=np.float32)[:, None] - sh / 2.0) * 0.45
    return dict(al=al, gold=gold, glow=glow, shadow=shadow, sxx=sxx, sw=sw, sh=sh, pad=pad)


def load_cover_bg(path, zoom=1.0, anchor_y=0.5):
    im = Image.open(path).convert('RGB')
    iw, ih = im.size
    scale = max(W / iw, H / ih) * zoom
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    im = im.resize((nw, nh), Image.LANCZOS)
    x0 = (nw - W) // 2
    y0 = int(round((nh - H) * anchor_y))
    y0 = max(0, min(nh - H, y0))
    return im.crop((x0, y0, x0 + W, y0 + H))


def prep_scene(spec):
    svg_rel, bg_file, cx, cy, nw, mode, bg_zoom, anchor_y, seed = spec
    svg_path = os.path.join(SVG_ROOT, svg_rel)
    bg_path = os.path.join(BG_ROOT, bg_file)
    for fp in (svg_path, bg_path):
        if not os.path.exists(fp):
            raise FileNotFoundError(f'[PREREQ FAIL] Missing {fp}')

    # Oversize bg by +7% for crisp butter-smooth zoom without edge clipping
    bg_base = load_cover_bg(bg_path, zoom=bg_zoom * 1.07, anchor_y=anchor_y)
    gold_obj = build_embossed_gold(svg_path, nw)
    rng = np.random.default_rng(seed)

    # Pre-bake subtle warm ambient backdrop glow on dark temple/silhouette arts so zero flat black feel
    bg_arr = np.asarray(bg_base, np.float32)
    bh, bw = bg_arr.shape[:2]
    if bg_file in ('bg4k-ayodhya-mandir.webp', 'bg5k-radha-krishna.webp'):
        yy, xx = np.mgrid[0:bh, 0:bw].astype(np.float32)
        d = np.sqrt(((xx - cx) / (W * 0.55)) ** 2 + ((yy - cy) / (H * 0.65)) ** 2)
        aura_col = rgb(62, 24, 6) if 'ayodhya' in bg_file else rgb(10, 26, 48)
        bg_arr = np.clip(bg_arr + np.exp(-d * d * 1.8)[..., None] * aura_col, 0, 255)

    # Warm shadow scrim behind left/sky region only for crisp metallic separation (never muddy global wash)
    yy, xx = np.mgrid[0:bh, 0:bw].astype(np.float32)
    dx = (xx - cx) / (nw * 0.85)
    dy = (yy - cy) / (gold_obj['sh'] * 0.72)
    local_vign = 1.0 - 0.34 * np.exp(-(dx * dx + dy * dy))
    if bg_file == 'darshan-hq-07-55537389317.webp':
        local_vign = 1.0 - 0.44 * np.exp(-(dx * dx + dy * dy))
    bg_arr = np.clip(bg_arr * local_vign[..., None], 0, 255).astype(np.uint8)
    bg_img = Image.fromarray(bg_arr)

    # Sample target points from glyph alpha for particle modes
    ys, xs = np.nonzero(gold_obj['al'] > 0.45)
    n_pts = 9500
    idx = rng.integers(0, len(xs), n_pts)
    tgt = np.stack([xs[idx] - gold_obj['sw'] / 2.0, ys[idx] - gold_obj['sh'] / 2.0], axis=1).astype(np.float32)
    bri = (rng.random(n_pts) ** 3.2 * 195.0 + 35.0).astype(np.float32)
    dl = rng.random(n_pts).astype(np.float32)
    r_init = (rng.random(n_pts) ** 0.85 * (nw * 0.56) + 12.0).astype(np.float32)
    th_init = (np.log(r_init / 10.0) * 2.1 + rng.integers(0, 3, n_pts) * 2.094 + rng.normal(0, 0.25, n_pts)).astype(np.float32)
    spd = (1.8 * (60.0 / (r_init + 60.0)) ** 0.5 + 0.35).astype(np.float32)
    drift_x = rng.normal(0, 85.0, n_pts).astype(np.float32)
    drift_y = rng.uniform(-260.0, -70.0, n_pts).astype(np.float32) if mode == 'ember' else rng.uniform(90.0, 290.0, n_pts).astype(np.float32)

    return dict(
        bg_img=bg_img, gold=gold_obj, cx=cx, cy=cy, nw=nw, mode=mode,
        tgt=tgt, bri=bri, dl=dl, r_init=r_init, th_init=th_init, spd=spd,
        drift_x=drift_x, drift_y=drift_y,
    )


def splat_fast(acc, px, py, weights):
    ok = (px > 1) & (px < W - 2) & (py > 1) & (py < H - 2)
    if not np.any(ok):
        return
    ix = px[ok].astype(np.int32)
    iy = py[ok].astype(np.int32)
    ww = weights[ok]
    acc[iy, ix] += ww
    acc[iy, ix + 1] += ww * 0.38
    acc[iy + 1, ix] += ww * 0.38
    acc[iy, ix - 1] += ww * 0.32
    acc[iy - 1, ix] += ww * 0.32


def render_scene_frame(sc, t):
    """Render one frame at local time t in [0, SCENE_DUR]. Strict warm gold, zero blue."""
    # Smoothstep slow zoom on background photo (1.0 -> 1.06 across scene)
    z = 1.0 + 0.06 * float(ss(t / SCENE_DUR))
    cw = W / z
    ch = H / z
    x0 = (W - cw) * 0.5
    y0 = (H - ch) * 0.5
    # Crop from pre-oversized bg_img (already WxH at max scale)
    bg_crop = sc['bg_img'].resize((W, H), Image.BILINEAR) if z <= 1.0001 else sc['bg_img'].crop(
        (int(x0), int(y0), int(x0 + cw), int(y0 + ch))
    ).resize((W, H), Image.BILINEAR)
    img = np.asarray(bg_crop, np.float32).copy()

    g = sc['gold']
    sw, sh = g['sw'], g['sh']
    cx, cy = sc['cx'], sc['cy']
    mode = sc['mode']

    # --- Particle layer (strict warm sunlit gold/amber ONLY, zero blue!) ---
    if mode in ('swirl', 'dustfall', 'ember'):
        p_fade = float(ss(t / 0.35) * (1.0 - ss((t - 2.35) / 0.75)))
        if p_fade > 0.01:
            if mode == 'swirl':
                ang = sc['th_init'] + sc['spd'] * t * 1.45
                col = 1.0 - 0.92 * float(np.clip((t - 0.9) / 0.65, 0, 1)) ** 2
                rr = sc['r_init'] * col * (1.0 - 0.05 * float(ss(t / 1.0)))
                e = np.clip((t - 0.85 - sc['dl'] * 0.45) / 0.85, 0, 1)
                e = 1.0 - (1.0 - e) ** 3
                sx = cx + rr * np.cos(ang)
                sy = cy + rr * np.sin(ang) * 0.52
                px = sx * (1.0 - e) + (cx + sc['tgt'][:, 0]) * e
                py = sy * (1.0 - e) + (cy + sc['tgt'][:, 1]) * e
            elif mode == 'dustfall':
                e = np.clip((t - 0.15 - sc['dl'] * 0.65) / 1.35, 0, 1)
                e = 1.0 - (1.0 - e) ** 3
                px = cx + sc['tgt'][:, 0] + sc['drift_x'] * (1.0 - e)
                py = cy + sc['tgt'][:, 1] - sc['drift_y'] * (1.0 - e)
            else:  # ember rise
                e = np.clip((t - 0.10 - sc['dl'] * 0.55) / 1.30, 0, 1)
                e = 1.0 - (1.0 - e) ** 3
                px = cx + sc['tgt'][:, 0] + sc['drift_x'] * 0.5 * (1.0 - e)
                py = cy + sc['tgt'][:, 1] - sc['drift_y'] * (1.0 - e)

            acc = np.zeros((H, W), np.float32)
            splat_fast(acc, px, py, sc['bri'] * p_fade * 0.85)
            acc = np.minimum(acc, 255.0)
            bloom = gauss_fast(acc, 3.0)
            gold_light = (acc[..., None] / 255.0) * rgb(255, 232, 168) + (bloom[..., None] / 255.0) * rgb(255, 178, 66) * 1.45
            img = np.clip(img + gold_light * (1.0 - img / 310.0), 0, 255)

    # --- Subtle warm ambient burst at reveal moment ---
    if mode == 'iris' or mode == 'curtain' or mode == 'swirl':
        b = t - (1.05 if mode == 'swirl' else 0.35)
        if 0.0 <= b < 1.1:
            f = math.exp(-b / 0.28)
            rx0, ry0 = max(0, cx - sw), max(0, cy - sh)
            rx1, ry1 = min(W, cx + sw), min(H, cy + sh)
            yy_r, xx_r = np.mgrid[ry0:ry1, rx0:rx1].astype(np.float32)
            d = np.sqrt((xx_r - cx) ** 2 + ((yy_r - cy) * 1.35) ** 2)
            burst = (np.exp(-(d / (210.0 + 180.0 * b)) ** 2) * f * 0.42)[..., None] * rgb(255, 212, 118)
            img[ry0:ry1, rx0:rx1] = np.clip(img[ry0:ry1, rx0:rx1] + burst, 0, 255)

    # --- Reveal mask per distinct Naam animation style (zero bounce, monotonic!) ---
    if mode == 'swirl':
        rev = float(glide_out((t - 1.35) / 1.15, 4.8))
        dist = np.abs(np.arange(sw, dtype=np.float32) - sw / 2.0)[None, :] / (sw / 2.0)
        vis_mask = ss((rev * 1.28 - dist) / 0.24)
        dy_off = int(round(12.0 * (1.0 - rev)))
        glints = (2.65, 3.85)
    elif mode == 'iris':
        rev = float(glide_out((t - 0.25) / 1.40, 4.5))
        yy_g, xx_g = np.mgrid[0:sh, 0:sw].astype(np.float32)
        dist = np.sqrt(((xx_g - sw / 2.0) / (sw * 0.52)) ** 2 + ((yy_g - sh / 2.0) / (sh * 0.52)) ** 2)
        vis_mask = ss((rev * 1.30 - dist) / 0.22)
        dy_off = int(round(16.0 * (1.0 - rev)))
        glints = (1.95, 3.50)
    elif mode == 'ember':
        rev = float(glide_out((t - 0.30) / 1.45, 4.6))
        v = 1.0 - (np.arange(sh, dtype=np.float32)[:, None] / max(1.0, float(sh)))
        vis_mask = ss((rev * 1.25 - v) / 0.22)
        dy_off = int(round(20.0 * (1.0 - rev)))
        glints = (2.05, 3.55)
    elif mode == 'curtain':
        rev = float(glide_out((t - 0.28) / 1.35, 5.0))
        u_abs = np.abs(np.arange(sw, dtype=np.float32)[None, :] - sw * 0.5) / (sw * 0.5)
        vis_mask = ss((rev * 1.22 - u_abs) / 0.18)
        dy_off = 0
        glints = (1.85, 3.40)
    elif mode == 'dustfall':
        rev = float(glide_out((t - 0.70) / 1.35, 4.5))
        vis_mask = np.full((sh, sw), rev, np.float32)
        dy_off = int(round(-14.0 * (1.0 - rev)))
        glints = (2.30, 3.70)
    else:  # flute horizontal sweep left-to-right
        rev = float(glide_out((t - 0.22) / 1.50, 4.8))
        u = np.arange(sw, dtype=np.float32)[None, :] / max(1.0, float(sw))
        vis_mask = ss((rev * 1.25 - u) / 0.20)
        dy_off = int(round(8.0 * (1.0 - rev)))
        glints = (2.00, 3.55)

    # Gentle living exit settle (last 0.45s keeps crisp through crossfade)
    col = g['gold'].copy()
    for t0 in glints:
        u = (t - t0) / 0.92
        if 0.0 < u < 1.0:
            sheen = np.exp(-((g['sxx'] - (-160.0 + u * (sw + 320.0))) / 44.0) ** 2)[..., None]
            col += sheen * (255.0 - col) * 0.88

    alpha = g['al'] * vis_mask
    x_l = int(cx - sw // 2)
    y_t = int(cy - sh // 2) + dy_off
    cx0, cy0 = max(0, -x_l), max(0, -y_t)
    cx1, cy1 = min(sw, W - x_l), min(sh, H - y_t)
    if cx1 > cx0 and cy1 > cy0:
        reg = img[y_t + cy0:y_t + cy1, x_l + cx0:x_l + cx1]
        a_sl = alpha[cy0:cy1, cx0:cx1, None]
        sh_sl = g['shadow'][cy0:cy1, cx0:cx1, None] * (0.48 * float(np.clip(vis_mask.mean() * 1.8, 0, 1)))
        gl_sl = g['glow'][cy0:cy1, cx0:cx1, None] * (0.68 * float(np.clip(vis_mask.mean() * 1.5, 0, 1)))
        # Crisp warm shadow + glowing golden aura + embossed metallic gold naam
        reg *= (1.0 - sh_sl)
        reg += gl_sl * rgb(235, 168, 52)
        reg[:] = np.clip(reg * (1.0 - a_sl) + col[cy0:cy1, cx0:cx1] * a_sl, 0, 255)

    return np.clip(img, 0, 255).astype(np.uint8)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.exists(AUDIO_PATH):
        raise FileNotFoundError(f'[PREREQ FAIL] Missing audio: {AUDIO_PATH}')

    print('[PREP] Building 6 embossed metallic-gold deity naam scenes...')
    t0 = time.time()
    scenes = [prep_scene(sp) for sp in SCENES]
    print(f'[PREP OK] {len(scenes)} scenes ready in {time.time() - t0:.1f}s')

    ff_cmd = [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
        '-t', str(TOTAL_DUR), '-i', AUDIO_PATH,
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', 'format=yuv420p,noise=alls=2:allf=t',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-profile:v', 'high', '-level', '4.1',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-af', f'treble=g=-2.5:f=6500,loudnorm=I=-14.0:TP=-1.0:LRA=9,afade=t=in:st=0:d=0.45,afade=t=out:st={TOTAL_DUR - 1.1:.2f}:d=1.1',
        '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        OUT_MP4,
    ]
    ff = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE)
    t_start = time.time()
    try:
        for i in range(TOTAL_FRAMES):
            tg = i / FPS
            s_idx = min(len(scenes) - 1, int(tg // SCENE_DUR))
            t_loc = tg - s_idx * SCENE_DUR
            fr = render_scene_frame(scenes[s_idx], t_loc)

            # Smooth 0.55s cross-dissolve into next scene
            if s_idx < len(scenes) - 1 and t_loc > (SCENE_DUR - XFADE):
                u = float(ss((t_loc - (SCENE_DUR - XFADE)) / XFADE))
                fr_next = render_scene_frame(scenes[s_idx + 1], max(0.0, t_loc - (SCENE_DUR - XFADE)))
                fr = np.clip(fr.astype(np.float32) * (1.0 - u) + fr_next.astype(np.float32) * u, 0, 255).astype(np.uint8)

            # Soft bookend fades
            if tg < 0.45:
                fr = (fr.astype(np.float32) * float(ss(tg / 0.45))).astype(np.uint8)
            elif tg > TOTAL_DUR - 0.65:
                fr = (fr.astype(np.float32) * float(1.0 - ss((tg - (TOTAL_DUR - 0.65)) / 0.65))).astype(np.uint8)

            ff.stdin.write(fr.tobytes())
            if (i + 1) % 150 == 0 or i == TOTAL_FRAMES - 1:
                print(f'[FRAME] {i + 1}/{TOTAL_FRAMES} ({tg:.1f}s) elapsed={time.time() - t_start:.1f}s', flush=True)
    finally:
        ff.stdin.close()
        rc = ff.wait()
        if rc != 0:
            raise RuntimeError(f'ffmpeg failed with exit {rc}')

    sz_mb = os.path.getsize(OUT_MP4) / (1024 * 1024)
    print(f'[DONE] {OUT_MP4} ({sz_mb:.2f} MB, {TOTAL_DUR}s, {W}x{H} @ {FPS}fps)')


if __name__ == '__main__':
    main()
