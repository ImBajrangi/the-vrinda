#!/usr/bin/env python3
"""
Making Music — FAITHFUL Full-Physics Replication of ~/Downloads/naam_sab_kuch/code/
Replicates the EXACT algorithms & particle counts from the original Python sources:
  1. 0.0 -  6.0s  intro.py       (30,000 pts, 7-substep motion blur, bilinear splat, helical vortex collapse,
                                  radial shockwave + horizontal anamorphic flare, curl swirl -> embossed 3D gold श्री राधा)
  2. 6.0 - 12.5s  stardust.py    (26,000 pts, 5-substep trails, left-to-right erase/land swirl morph
                                  shri_krishna_1 -> shri_krishna_3, bokeh, cross-hair sparkles, quiet rising dust)
  3. 12.5 - 19.0s galaxy_naam.py (24,000 pts, 4-substep trails, 2-arm spiral collapse -> burst with kick,
                                  shockwave + flare, damped harmonic punch, flowing star-texture inside श्री शिव)
  4. 19.0 - 24.0s make.py        (write_on edge draw + 7 glowing trailing comet dots riding the live edge,
                                  sweeping diagonal specular band, embossed 3D gold श्री राम)

Adaptations strictly matching user locks:
  - Warm sunlit gold/amber palette throughout (zero cool blue oval rings)
  - Full-bleed sacred background picture alive on EVERY frame (zero empty black voids, zero tourists)
  - Strictly ONE Naam animation focus at a time (zero lyrics, subtitles, cutouts, or clutter)
  - TV-range yuv420p BT.709, -14.0 LUFS + alimiter=-1.2dB strict true-peak ceiling, 48kHz AAC
"""
import io
import math
import os
import random
import subprocess
import time
import cairosvg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = '/Users/sakhi/code/vrindopnisad'
SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs'
BG_ROOT = os.path.join(ROOT, 'scratch/making-music/assets/backgrounds')
AUDIO_PATH = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a'
OUT_DIR = os.path.join(ROOT, 'scratch/making-music/video-proof')
OUT_MP4 = os.path.join(OUT_DIR, 'naam_real_physics_reel_16x9.mp4')

W, H, FPS = 1920, 1080, 30
XFADE = 0.45
SEG_DURS = [6.0, 6.5, 6.5, 5.0]
TOTAL_DUR = sum(SEG_DURS)  # 24.0s exact
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))

yy_full, xx_full = np.mgrid[0:H, 0:W].astype(np.float32)


def rgb(*c):
    return np.array(c, np.float32)


def ss(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def gauss(a, r):
    h, w = a.shape[:2]
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    sm = im.resize((max(1, w // 4), max(1, h // 4)), Image.BOX).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(sm.resize((w, h), Image.BICUBIC), np.float32)


def bloom(acc, div, r):
    sm = Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8)).resize((W // div, H // div), Image.BOX).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(sm.resize((W, H), Image.BILINEAR), np.float32)[..., None]


def splat(acc, p, w):
    """Exact bilinear sub-pixel np.bincount splat from intro.py / stardust.py / galaxy_naam.py."""
    x, y = p[:, 0], p[:, 1]
    ok = (x > 1) & (x < W - 3) & (y > 1) & (y < H - 3)
    if not np.any(ok):
        return
    x, y, w = x[ok], y[ok], w[ok]
    ix, iy = x.astype(np.int32), y.astype(np.int32)
    fx, fy = x - ix, y - iy
    flat = acc.ravel()
    base_idx = iy * W + ix
    for offset, frac in ((0, (1 - fx) * (1 - fy)), (1, fx * (1 - fy)), (W, (1 - fx) * fy), (W + 1, fx * fy)):
        flat += np.bincount(base_idx + offset, weights=w * frac, minlength=W * H).astype(np.float32)


def soft_sprite(r, al=255):
    m = Image.new('L', (r * 4, r * 4))
    ImageDraw.Draw(m).ellipse([r, r, r * 3, r * 3], fill=al)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(r * 0.22)), np.float32) / 255.0


def add_sprite(img, spr, x, y, col):
    sh, sw = spr.shape
    x0, y0 = int(x - sw / 2), int(y - sh / 2)
    a, b, c, d_ = max(0, -x0), max(0, -y0), min(sw, W - x0), min(sh, H - y0)
    if c > a and d_ > b:
        img[y0 + b:y0 + d_, x0 + a:x0 + c] += spr[b:d_, a:c, None] * col


def load_cover_bg(fname, zoom=1.0, anchor_y=0.5, cx=None, cy=None, warm_aura=None, scrim_strength=0.28, span_w=700):
    fp = os.path.join(BG_ROOT, fname)
    im = Image.open(fp).convert('RGB')
    iw, ih = im.size
    sc = max(W / iw, H / ih) * zoom * 1.06
    nw, nh = int(round(iw * sc)), int(round(ih * sc))
    im = im.resize((nw, nh), Image.LANCZOS)
    x0 = (nw - W) // 2
    y0 = max(0, min(nh - H, int(round((nh - H) * anchor_y))))
    arr = np.asarray(im.crop((x0, y0, x0 + W, y0 + H)), np.float32)
    if warm_aura is not None and cx is not None:
        d = np.sqrt(((xx_full - cx) / (W * 0.55)) ** 2 + ((yy_full - cy) / (H * 0.65)) ** 2)
        arr = np.clip(arr + np.exp(-d * d * 1.9)[..., None] * rgb(*warm_aura), 0, 255)
    if cx is not None and scrim_strength > 0:
        d = ((xx_full - cx) / span_w) ** 2 + ((yy_full - cy) / 380.0) ** 2
        arr *= (1.0 - scrim_strength * np.exp(-d))[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def zoomed_bg(bg_im, z):
    if z <= 1.0001:
        return np.asarray(bg_im, np.float32).copy()
    cw, ch = W / z, H / z
    x0, y0 = (W - cw) * 0.5, (H - ch) * 0.5
    return np.asarray(bg_im.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.BILINEAR), np.float32).copy()


def embossed_gold(svg_rel, target_w):
    """Exact 3D normal-mapped embossed gold bevel from intro.py."""
    path = os.path.join(SVG_ROOT, svg_rel)
    a = Image.open(io.BytesIO(cairosvg.svg2png(url=path, output_width=target_w * 2))).getchannel('A')
    th = max(1, int(a.height * target_w / a.width))
    a = a.resize((target_w, th), Image.LANCZOS)
    pad = 64
    p = Image.new('L', (target_w + pad * 2, th + pad * 2), 0)
    p.paste(a, (pad, pad))
    al = np.asarray(p, np.float32) / 255.0
    hgt = np.asarray(p.filter(ImageFilter.GaussianBlur(3.2)), np.float32) / 255.0
    gy, gx = np.gradient(hgt * 9.0)
    n = np.stack([-gx, -gy, np.ones_like(gx)], 2)
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    sh, sw = al.shape
    v = np.clip((np.arange(sh) - pad) / max(1.0, float(th)), 0, 1)
    ramp = np.stack([
        np.interp(v, [0, 0.3, 0.52, 0.62, 1.0], ch)
        for ch in zip((255, 244, 200), (246, 201, 104), (186, 128, 48), (228, 176, 82), (255, 224, 146))
    ], 1).astype(np.float32)[:, None, :]
    diff = np.clip(n @ (rgb(-0.4, -0.7, 0.6) / 1.005), 0, 1)[..., None]
    spec = (np.clip(n @ (rgb(-0.3, -0.55, 0.78) / 1.001), 0, 1) ** 24)[..., None] * 125.0
    gold = np.clip(ramp * (0.55 + 0.62 * diff) + spec, 0, 255)
    glow = gauss(al * 255.0, 6.0)[..., None] / 255.0
    shad = gauss(al * 255.0, 5.0)[..., None] / 255.0
    sxx = np.arange(sw, dtype=np.float32)[None, :] + (np.arange(sh, dtype=np.float32)[:, None] - sh / 2.0) * 0.5
    return dict(al=al, gold=gold, glow=glow, shad=shad, sxx=sxx, sw=sw, sh=sh, pad=pad, tw=target_w, th=th)


def full_canvas_art(svg_rel, cx, cy, max_w, max_h, n_pts, rng):
    """Exact full-canvas mask/col/glow/sorted-pts from stardust.py & galaxy_naam.py."""
    path = os.path.join(SVG_ROOT, svg_rel)
    a = Image.open(io.BytesIO(cairosvg.svg2png(url=path, output_width=1600))).getchannel('A')
    a.thumbnail((max_w, max_h), Image.LANCZOS)
    m_im = Image.new('L', (W, H), 0)
    m_im.paste(a, (int(cx - a.width // 2), int(cy - a.height // 2)))
    m = np.asarray(m_im, np.float32) / 255.0
    ys, xs = np.nonzero(m > 0.5)
    idx = rng.choice(len(xs), n_pts)
    pts = np.stack([xs[idx], ys[idx]], 1).astype(np.float32) + rng.random((n_pts, 2), dtype=np.float32)
    pts = pts[np.argsort(pts[:, 0] + rng.normal(0, 24, n_pts))]
    # Rich 3D embossed bevel right on full canvas!
    hgt = np.asarray(m_im.filter(ImageFilter.GaussianBlur(3.2)), np.float32) / 255.0
    gy, gx = np.gradient(hgt * 9.0)
    n = np.stack([-gx, -gy, np.ones_like(gx)], 2)
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    g_v = np.clip((yy_full - (cy - a.height / 2.0)) / max(1.0, float(a.height)), 0, 1)[..., None]
    ramp = np.where(
        g_v < 0.5,
        rgb(255, 250, 224) + (rgb(246, 196, 92) - rgb(255, 250, 224)) * g_v * 2.0,
        rgb(246, 196, 92) + (rgb(255, 226, 150) - rgb(246, 196, 92)) * (g_v * 2.0 - 1.0),
    )
    diff = np.clip(n @ (rgb(-0.4, -0.7, 0.6) / 1.005), 0, 1)[..., None]
    spec = (np.clip(n @ (rgb(-0.3, -0.55, 0.78) / 1.001), 0, 1) ** 24)[..., None] * 115.0
    col = np.clip(ramp * (0.58 + 0.58 * diff) + spec, 0, 255).astype(np.float32)
    gl = gauss(m * 255.0, 6.0)[..., None] / 255.0
    sh = gauss(m * 255.0, 5.0)[..., None] / 255.0
    return dict(mask=m[..., None], col=col, gl=gl, sh=sh, pts=pts, x0=float(xs.min()), x1=float(xs.max()), ys=ys, xs=xs)


# ==============================================================================
# SCENE 1: EXACT intro.py — 30,000 pts, 7-substep motion blur, helical collapse,
#          shockwave + anamorphic flare, curl swirl -> 3D embossed श्री राधा
# ==============================================================================
class Scene1Intro:
    def __init__(self):
        self.dur = SEG_DURS[0]  # 6.0s
        self.cx, self.cy = 1170.0, 315.0
        self.bg = load_cover_bg('bg4k-prem-mandir.webp', zoom=1.22, anchor_y=0.20, cx=self.cx, cy=self.cy, scrim_strength=0.14, span_w=640)
        self.g = embossed_gold('shri_radha/shri_radha_1.svg', 720)
        rng = np.random.default_rng(11)
        self.N = 30000
        self.r = (rng.random(self.N) ** 0.9 * 480.0 + 8.0).astype(np.float32)
        self.th = (np.log(self.r / 8.0) * 2.2 + rng.integers(0, 3, self.N) * 2.094 + rng.normal(0, 0.22, self.N)).astype(np.float32)
        self.spd = (1.9 * (60.0 / (self.r + 60.0)) ** 0.5 + 0.25).astype(np.float32)
        self.bri = (rng.random(self.N) ** 4.0 * 195.0 + 18.0).astype(np.float32)
        self.dl = rng.random(self.N).astype(np.float32)
        self.curl = rng.normal(0, 110.0, (self.N, 2)).astype(np.float32)
        ys, xs = np.nonzero(self.g['al'] > 0.5)
        idx = rng.integers(0, len(xs), self.N)
        self.tgt = (np.stack([xs[idx] - self.g['sw'] / 2.0, ys[idx] - self.g['sh'] / 2.0], 1) + rng.random((self.N, 2))).astype(np.float32)
        self.tone = np.clip(self.r / 430.0, 0, 1)
        self.C0 = rgb(self.cx, self.cy)

    def particles(self, t):
        # Time-compressed exact intro.py curve: spin (0-1.6), collapse (1.6-2.4), burst+curl (2.4-3.7)
        ts = t * 1.45
        ang = self.th + self.spd * ts * 1.25
        rr = self.r * ss(ts / 1.5 + 0.28 - self.r / 900.0)
        col = 1.0 - 0.97 * float(np.clip((ts - 2.3) / 0.9, 0, 1)) ** 3
        tw = float(ss((ts - 2.3) / 0.9)) * 2.2
        x = rr * col * np.cos(ang + tw)
        y = rr * col * np.sin(ang + tw) * 0.5
        gal = np.stack([x * 0.97 + y * 0.24, -x * 0.24 + y * 0.97], 1)
        if ts < 3.2:
            return self.C0 + gal
        e = np.clip((ts - 3.2 - self.dl * 0.45) / 1.0, 0, 1)
        e = 1.0 - (1.0 - e) ** 4
        swirl = (1.0 - e) * 2.1
        c_, s_ = np.cos(swirl), np.sin(swirl)
        q = np.stack([self.tgt[:, 0] * c_ - self.tgt[:, 1] * s_, self.tgt[:, 0] * s_ + self.tgt[:, 1] * c_], 1) * e[:, None]
        return self.C0 + q + self.curl * (np.sin(np.pi * e) * (1.0 - e))[:, None]

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.055 * float(ss(t / self.dur)))
        ts = t * 1.45
        light = np.zeros((H, W, 3), np.float32)
        settled = float(ss((ts - 4.2) / 0.8))
        if t > 0.05:
            warm = np.zeros((H, W), np.float32)
            amber = np.zeros((H, W), np.float32)
            # EXACT 7-substep temporal motion blur from intro.py!
            for j in range(7):
                q = self.particles(max(0.0, t - j * 0.007))
                wt = self.bri * (0.34 if j else 0.82) * float(ss(ts / 0.7)) * (1.0 - 0.95 * settled)
                m = self.tone < 0.45
                splat(warm, q[m], wt[m])
                splat(amber, q[~m], wt[~m])
            wc = rgb(255, 232, 178)
            ac = rgb(255, 190, 88)
            light += (np.minimum(warm, 255.0)[..., None] / 255.0) * wc + (np.minimum(amber, 255.0)[..., None] / 255.0) * ac
            light += (gauss(np.minimum(warm, 255.0), 3.0)[..., None] / 255.0) * rgb(255, 166, 62) * 2.0
            light += (gauss(np.minimum(amber, 255.0), 3.0)[..., None] / 255.0) * rgb(240, 148, 42) * 1.8

        ex, ey = xx_full - self.cx, yy_full - self.cy
        core = float(ss((ts - 0.5) / 1.8) * (1.0 - ss((ts - 3.2) / 0.32))) * (1.0 + 1.6 * float(ss((ts - 2.5) / 0.7)))
        if core > 0.01:
            light += (np.exp(-(ex ** 2 + (ey * 1.5) ** 2) / (34 + 16 * core) ** 2) * core * 0.72)[..., None] * rgb(255, 236, 190)

        # EXACT shockwave ring + horizontal anamorphic lens flare (warm gold only!)
        b = ts - 3.2
        if 0.0 <= b < 1.5:
            f = math.exp(-b / 0.24)
            light += (np.exp(-(ex ** 2 + ey ** 2) / 290.0 ** 2) * f * 0.72)[..., None] * rgb(255, 232, 185)
            light += (np.exp(-(ey / 4.2) ** 2 - (ex / 780.0) ** 2) * f * 0.85)[..., None] * rgb(255, 214, 128)
            R = 40.0 + 680.0 * (1.0 - (1.0 - b / 1.5) ** 3)
            light += (np.exp(-((np.sqrt(ex ** 2 + (ey * 1.8) ** 2) - R) / (4.0 + 14.0 * b)) ** 2) * (1.0 - b / 1.5) ** 2 * 0.75)[..., None] * rgb(255, 214, 134)

        img += light * (1.0 - np.minimum(img, 255.0) / 310.0)

        # Embossed 3D metallic gold Naam + twin diagonal glint sweeps
        rev = float(ss((ts - 3.7) / 1.05))
        if rev > 0.0:
            col = self.g['gold'].copy()
            for t0 in (3.65, 4.95):
                u = (t - t0) / 0.95
                if 0.0 < u < 1.0:
                    col += (np.exp(-((self.g['sxx'] - (-150.0 + u * (self.g['sw'] + 300.0))) / 38.0) ** 2)[..., None]) * (255.0 - col) * 0.9
            dist = np.abs(np.arange(self.g['sw'], dtype=np.float32) - self.g['sw'] / 2.0)[None, :] / (self.g['sw'] / 2.0)
            vis = self.g['al'] * ss((rev * 1.25 - dist) / 0.25)
            x0, y0 = int(self.cx - self.g['sw'] / 2.0), int(self.cy - self.g['sh'] / 2.0)
            cx0, cy0 = max(0, -x0), max(0, -y0)
            cx1, cy1 = min(self.g['sw'], W - x0), min(self.g['sh'], H - y0)
            reg = img[y0 + cy0:y0 + cy1, x0 + cx0:x0 + cx1]
            a_ = vis[cy0:cy1, cx0:cx1, None]
            reg *= (1.0 - self.g['shad'][cy0:cy1, cx0:cx1] * 0.35 * rev)
            reg += self.g['glow'][cy0:cy1, cx0:cx1] * rgb(225, 148, 46) * 0.65 * rev
            reg[:] = reg * (1.0 - a_) + col[cy0:cy1, cx0:cx1] * a_
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 2: EXACT stardust.py — 26,000 pts, 5-substep glowing trails, L->R swirl morph
#          shri_krishna_1 -> shri_krishna_3 + cross-hair sparkles + bokeh + rising dust
# ==============================================================================
class Scene2Stardust:
    def __init__(self):
        self.dur = SEG_DURS[1]  # 6.5s
        self.cx, self.cy = 480.0, 405.0
        self.bg = load_cover_bg('bg-moonlit-krishna-lake.webp', zoom=1.02, anchor_y=0.45, cx=self.cx, cy=self.cy, scrim_strength=0.14, span_w=460)
        rng = np.random.default_rng(5)
        random.seed(5)
        self.N = 26000
        self.A = full_canvas_art('shri_krishna/shri_krishna_1.svg', self.cx, self.cy, 620, 460, self.N, rng)
        self.B = full_canvas_art('shri_krishna/shri_krishna_3.svg', self.cx, self.cy, 560, 500, self.N, rng)
        self.delay = (np.linspace(0, 1, self.N) * 0.42 + rng.random(self.N) * 0.08).astype(np.float32)
        self.spread = rng.normal(0, 1, (self.N, 2)).astype(np.float32)
        self.phase = (rng.random(self.N) * 6.283).astype(np.float32)
        self.power = (rng.random(self.N) ** 3 * 1.3 + 0.35).astype(np.float32)
        self.big = rng.random(self.N) < 0.025
        self.PX = np.clip((xx_full - (self.cx - 320.0)) / 640.0, 0, 1)
        self.BOK = [soft_sprite(r, 255) for r in (5, 11, 20)]
        self.bokeh = [(random.uniform(60, 920), random.random(), random.randrange(3), random.uniform(0.14, 0.38)) for _ in range(28)]
        self.glints = [(random.random(), random.random()) for _ in range(14)]
        self.ctr = rgb(self.cx, self.cy)

    def positions(self, m, a, b):
        e = ss((m - self.delay) / 0.5)
        bl = np.sin(np.pi * e)
        p = a + (b - a) * e[:, None] - self.ctr
        rot = bl * (2.6 + 0.5 * np.sin(self.phase))
        c, sn = np.cos(rot), np.sin(rot)
        q = np.stack([p[:, 0] * c - p[:, 1] * sn, (p[:, 0] * sn + p[:, 1] * c) * (1.0 - 0.3 * bl)], 1)
        ang = self.phase + e * 7.0
        return q + self.ctr + bl[:, None] * (self.spread * 24.0 + np.stack([np.cos(ang), np.sin(ang)], 1) * 20.0), bl

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.055 * float(ss(t / self.dur)))
        # Timeline: 0-1.9 hold A (specular + sparkles), 1.9-4.9 exact stardust morph A->B, 4.9-6.5 hold B
        m = max(0.0, min(1.0, (t - 1.9) / 3.0))
        br = 0.5 + 0.5 * math.sin(2.0 * math.pi * t / 3.0)
        for bx, ph, idx, al in self.bokeh:
            v = (t / 8.0 + ph) % 1.0
            add_sprite(img, self.BOK[idx], bx + 26.0 * math.sin(6.283 * v + ph * 9.0), H - v * H, rgb(255, 200, 110) * al * math.sin(math.pi * v))

        out_ = ss((m - (self.PX * 0.42 + 0.02)) / 0.07)[..., None]
        in_ = ss((m - (self.PX * 0.42 + 0.50)) / 0.08)[..., None]
        light = np.zeros((H, W, 3), np.float32)

        for dsn, vis in ((self.A, 1.0 - out_), (self.B, in_)):
            a = dsn['mask'] * vis
            if a.max() <= 0.01:
                continue
            img *= (1.0 - dsn['sh'] * vis * 0.36)
            light += dsn['gl'] * vis * rgb(255, 160, 48) * (0.42 + 0.2 * br)
            c = dsn['col']
            if 0.3 < t < 1.85 and dsn is self.A:
                band = np.exp(-((xx_full + (yy_full - self.cy) * 0.45 - ((t - 0.3) / 1.55 * 1000.0 + (self.cx - 500.0))) / 50.0) ** 2)[..., None]
                c = c + band * (rgb(255, 255, 255) - c)
            if 5.1 < t < 6.4 and dsn is self.B:
                band = np.exp(-((xx_full + (yy_full - self.cy) * 0.45 - ((t - 5.1) / 1.3 * 1000.0 + (self.cx - 500.0))) / 50.0) ** 2)[..., None]
                c = c + band * (rgb(255, 255, 255) - c)
            img = img * (1.0 - a) + c * a

        # EXACT cross-hair sparkle glints from stardust.py!
        if m == 0.0 or m == 1.0:
            cur = self.A if m == 0.0 else self.B
            ys, xs = cur['ys'], cur['xs']
            for r_i, ph in self.glints:
                v = math.sin(math.pi * ((t * 1.15 + ph) % 1.0)) ** 10
                if v > 0.06:
                    ii = int(r_i * (len(xs) - 1))
                    px, py = int(xs[ii]), int(ys[ii])
                    add_sprite(img, self.BOK[0], px, py, rgb(255, 250, 228) * v)
                    L = int(8 + 24 * v)
                    if L <= px < W - L and L <= py < H - L:
                        fall = (1.0 - np.abs(np.linspace(-1.0, 1.0, 2 * L)))[:, None] * rgb(255, 240, 198) * v
                        img[py, px - L:px + L] += fall
                        img[py - L:py + L, px] += fall

        # EXACT 5-substep glowing stardust bridge trails!
        acc = np.zeros((H, W), np.float32)
        if 0.0 < m < 1.0:
            for k_, wt in enumerate((1.0, 0.55, 0.32, 0.18, 0.10)):
                p, bl = self.positions(max(0.0, m - k_ * 0.011), self.A['pts'], self.B['pts'])
                amp = np.clip(bl * 5.0, 0, 1) * self.power * (0.75 + 0.25 * np.sin(self.phase * 3.0 + t * 11.0))
                splat(acc, p, amp * wt * 150.0)
                if k_ == 0:
                    for idx in np.nonzero(self.big & (bl > 0.15))[0][::4]:
                        add_sprite(img, self.BOK[0], p[idx, 0], p[idx, 1], rgb(255, 214, 140) * 0.35 * bl[idx])

        # Quiet golden dust continuously rising off the letters
        v = (t / 3.0 + self.phase[:700] / 6.283) % 1.0
        q_base = self.A['pts'][::self.N // 700][:700] if m < 0.5 else self.B['pts'][::self.N // 700][:700]
        splat(acc, q_base + np.stack([self.spread[:700, 0] * 38.0 * v, -v * 125.0], 1), np.sin(np.pi * v) * 120.0 * max(0.0, 1.0 - abs(m - 0.5) * 0.0))

        core = np.clip(acc, 0, 255)[..., None] / 255.0
        light += core * rgb(255, 230, 166)
        light += bloom(acc, 3, 3) / 255.0 * rgb(255, 160, 48) * 1.65 + bloom(acc, 8, 4) / 255.0 * rgb(255, 118, 32) * 1.5
        img = img + light * (1.0 - np.minimum(img, 255.0) / 310.0)
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 3: EXACT galaxy_naam.py — 24,000 spiral pts, 4-substep trails, collapse,
#          shockwave + flare, damped harmonic punch, flowing star-texture in श्री शिव
# ==============================================================================
class Scene3GalaxyNaam:
    def __init__(self):
        self.dur = SEG_DURS[2]  # 6.5s
        self.cx, self.cy = 490.0, 495.0
        self.bg = load_cover_bg('bg4k-lord-shiva-1.webp', zoom=1.02, anchor_y=0.34, cx=self.cx, cy=self.cy, scrim_strength=0.14, span_w=540)
        rng = np.random.default_rng(7)
        self.D = full_canvas_art('shri_shiv/shri_shiv_1.svg', self.cx, self.cy, 680, 440, 24000, rng)
        self.N2 = 24000
        ga = np.log((rng.random(self.N2) ** 0.8 * 500.0 + 20.0) / 20.0) * 2.0
        self.gr = (20.0 * np.exp(ga / 2.0)).astype(np.float32)
        self.ga = (ga + rng.integers(0, 2, self.N2) * np.pi + rng.normal(0, 0.3, self.N2)).astype(np.float32)
        self.gk = np.ones(self.N2, np.float32)
        loose = rng.random(self.N2) < 0.2
        self.gr[loose] = rng.random(loose.sum()) * 520.0 + 40.0
        self.ga[loose] = rng.random(loose.sum()) * 6.283
        self.gk[loose] = 2.0
        self.inner = self.gr < 170.0
        self.bri = (rng.random(self.N2) ** 3 * 225.0 + 45.0).astype(np.float32)
        self.dl = rng.random(self.N2).astype(np.float32)
        self.kick = rng.normal(0, 150.0, (self.N2, 2)).astype(np.float32)
        pts = self.D['pts']
        self.L = (pts[rng.integers(0, len(pts), self.N2)] + rng.normal(0, 0.7, (self.N2, 2))).astype(np.float32)
        self.stars_tex = np.zeros((H, W), np.float32)
        splat(self.stars_tex, np.stack([rng.random(2800) * W, rng.random(2800) * H], 1), rng.random(2800) ** 3 * 2.2)
        self.stars_tex = np.clip(self.stars_tex, 0, 1)
        self.C = rgb(self.cx, self.cy)

    def gpos(self, tt):
        an = self.ga + 2.0 * math.pi * tt / 10.0 * self.gk
        x = self.gr * np.cos(an)
        y = self.gr * np.sin(an) * 0.56
        return np.stack([self.cx + x * 0.97 + y * 0.25, self.cy - x * 0.25 + y * 0.97], 1)

    def positions_at(self, uu):
        G = self.gpos(uu)
        if uu < 1.55:
            return G
        if uu < 2.45:
            e = ((uu - 1.55) / 0.90) ** 2.6
            q = G - self.C
            th = e * 2.8
            c_, sn = math.cos(th), math.sin(th)
            return self.C + np.stack([q[:, 0] * c_ - q[:, 1] * sn, q[:, 0] * sn + q[:, 1] * c_], 1) * (1.0 - 0.97 * e)
        e = np.clip((uu - 2.45 - self.dl * 0.35) / 1.05, 0, 1)
        out = 1.0 - (1.0 - e) ** 4
        q = self.L - self.C
        th = (1.0 - out) * 2.4
        c_, sn = np.cos(th), np.sin(th)
        p = self.C + np.stack([q[:, 0] * c_ - q[:, 1] * sn, q[:, 0] * sn + q[:, 1] * c_], 1) * out[:, None]
        return p + self.kick * (np.sin(np.pi * e) * (1.0 - e))[:, None]

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.055 * float(ss(t / self.dur)))
        warm = np.zeros((H, W), np.float32)
        amber = np.zeros((H, W), np.float32)
        settled = float(ss((t - 3.65) / 0.55))
        # EXACT 4-substep motion blur trails from galaxy_naam.py!
        for k_, wt in enumerate((1.0, 0.50, 0.28, 0.14)):
            p = self.positions_at(max(0.0, t - k_ * 0.022))
            amp = self.bri * wt * (1.0 - 0.88 * settled)
            splat(warm, p[self.inner], amp[self.inner])
            splat(amber, p[~self.inner], amp[~self.inner])

        light = (np.clip(warm, 0, 255)[..., None] / 255.0) * rgb(255, 234, 178)
        light += (np.clip(amber, 0, 255)[..., None] / 255.0) * rgb(255, 194, 92)
        light += bloom(warm, 4, 3) / 255.0 * rgb(255, 168, 66) * 1.85 + bloom(amber, 4, 3) / 255.0 * rgb(245, 146, 48) * 1.75

        core_ = float(ss(t / 1.55) * (1.0 - ss((t - 2.45) / 0.45)) * (1.0 + 2.2 * ss((t - 1.7) / 0.75)))
        if core_ > 0.01:
            d = np.exp(-(((xx_full - self.cx) / (44 + 18 * core_)) ** 2 + ((yy_full - self.cy) / (34 + 14 * core_)) ** 2))[..., None]
            light += d * rgb(255, 238, 198) * core_ * 0.82

        dt = t - 2.45
        if 0.0 <= dt < 1.55:
            f = math.exp(-dt / 0.21)
            light += np.exp(-(((xx_full - self.cx) / 480.0) ** 2 + ((yy_full - self.cy) / 380.0) ** 2))[..., None] * rgb(255, 236, 200) * f * 0.88
            light += np.exp(-(((xx_full - self.cx) / 860.0) ** 2 + ((yy_full - self.cy) / 14.0) ** 2))[..., None] * rgb(255, 214, 128) * f
            rr = np.hypot(xx_full - self.cx, (yy_full - self.cy) * 1.45)
            R = 55.0 + 960.0 * (1.0 - (1.0 - dt / 1.55) ** 2.4)
            light += (np.exp(-((rr - R) / (8.0 + 28.0 * dt)) ** 2) * (1.0 - dt / 1.55) ** 2)[..., None] * rgb(255, 210, 126) * 1.05

        img += light * (1.0 - np.minimum(img, 255.0) / 310.0)

        # EXACT damped harmonic punch + flowing star texture inside gold letters!
        vis = float(ss((t - 3.30) / 0.45))
        if vis > 0.0:
            punch = 1.0 + 0.13 * math.exp(-max(0.0, t - 3.45) * 4.0) * math.cos(max(0.0, t - 3.45) * 11.0) if t > 3.45 else 1.0
            z = 1.0 / punch

            def zoom(arr):
                im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
                return np.asarray(im.transform((W, H), Image.AFFINE, (z, 0, self.cx * (1 - z), 0, z, self.cy * (1 - z)), Image.BILINEAR), np.float32)

            m_ = zoom(self.D['mask'][..., 0] * 255.0)[..., None] / 255.0 * vis
            c = zoom(self.D['col'])
            flow = np.roll(self.stars_tex, (int(50 * math.sin(2.0 * math.pi * t / 8.0)), int(t * 220.0)), (0, 1))[..., None]
            band = np.exp(-((xx_full + (yy_full - self.cy) * 0.45 - ((t - 4.35) / 1.4 * 1200.0 + (self.cx - 600.0))) / 75.0) ** 2)[..., None]
            c = c + (rgb(255, 255, 255) - c) * np.clip(flow * 0.85 + band * 0.85, 0, 1)
            img *= (1.0 - zoom(self.D['sh'][..., 0] * 255.0)[..., None] / 255.0 * vis * 0.36)
            img += zoom(self.D['gl'][..., 0] * 255.0)[..., None] / 255.0 * vis * rgb(255, 168, 58) * 0.58
            img = img * (1.0 - m_) + c * m_
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 4: EXACT make.py write_on — progressive edge draw + 7 live glowing comet dots
#          + sweeping diagonal light band + soft embossed gold श्री राम
# ==============================================================================
class Scene4WriteOn:
    def __init__(self):
        self.dur = SEG_DURS[3]  # 5.0s
        self.cx, self.cy = 385.0, 505.0
        self.bg = load_cover_bg('bg4k-ayodhya-mandir.webp', zoom=1.02, anchor_y=0.50, cx=self.cx, cy=self.cy, warm_aura=(64, 24, 6), scrim_strength=0.14, span_w=460)
        self.g = embossed_gold('shri_ram/shri_ram_1.svg', 560)
        self.DOT = soft_sprite(14, 240)

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.055 * float(ss(t / self.dur)))
        w, h = self.g['sw'], self.g['sh']
        y_float = int(round(8.0 * math.sin(2.0 * math.pi * t / 4.0)))
        q = float(ss((t - 0.25) / 2.2))
        edge = -60.0 + (w + 120.0) * q
        x_arr = np.arange(w, dtype=np.float32)[None, :]
        ramp = np.clip((edge + 40.0 - x_arr) / 80.0, 0.0, 1.0)
        al = self.g['al'] * ramp
        col = self.g['gold'].copy()
        if 2.6 < t < 4.2:
            u = (t - 2.6) / 1.6
            gx = u * (w + 200.0) - 100.0
            yy_l = np.arange(h, dtype=np.float32)[:, None]
            diag = np.exp(-((x_arr + (yy_l - h / 2.0) * 0.45 - gx) / 42.0) ** 2)[..., None]
            col = col + diag * (rgb(255, 255, 248) - col) * 0.9

        x0, y0 = int(self.cx - w / 2.0), int(self.cy - h / 2.0) + y_float
        cx0, cy0 = max(0, -x0), max(0, -y0)
        cx1, cy1 = min(w, W - x0), min(h, H - y0)
        reg = img[y0 + cy0:y0 + cy1, x0 + cx0:x0 + cx1]
        a_ = al[cy0:cy1, cx0:cx1, None]
        reg *= (1.0 - self.g['shad'][cy0:cy1, cx0:cx1] * ramp[cy0:cy1, cx0:cx1, None] * 0.4)
        reg += self.g['glow'][cy0:cy1, cx0:cx1] * ramp[cy0:cy1, cx0:cx1, None] * rgb(255, 178, 52) * (0.55 + 0.25 * math.sin(math.pi * t / 2.0) ** 2)
        reg[:] = reg * (1.0 - a_) + col[cy0:cy1, cx0:cx1] * a_

        # EXACT 7 glowing comet dots riding the live write_on leading edge!
        if 0.0 < q < 1.0:
            for j in range(7):
                dx = self.cx - w / 2.0 + edge + 18.0 * math.sin(j * 2.1 + t * 9.0)
                dy = self.cy + y_float - h * 0.30 + j * h * 0.10 + 14.0 * math.sin(t * 7.0 + j)
                add_sprite(img, self.DOT, dx, dy, rgb(255, 224, 152) * 0.92)
        return np.clip(img, 0, 255).astype(np.uint8)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.exists(AUDIO_PATH):
        raise FileNotFoundError(f'Missing audio: {AUDIO_PATH}')
    t0 = time.time()
    print('[PREP] Building 4 FULL-PHYSICS naam intro scenes (30k/26k/24k pts + write_on)...', flush=True)
    scenes = [Scene1Intro(), Scene2Stardust(), Scene3GalaxyNaam(), Scene4WriteOn()]
    starts = []
    acc = 0.0
    for d in SEG_DURS:
        starts.append(acc)
        acc += d
    print(f'[PREP OK] {len(scenes)} scenes ready in {time.time() - t0:.1f}s', flush=True)

    ff_cmd = [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
        '-t', str(TOTAL_DUR), '-i', AUDIO_PATH,
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', 'format=yuv420p,noise=alls=2:allf=t',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-profile:v', 'high', '-level', '4.1',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-af', f'treble=g=-2.5:f=6500,loudnorm=I=-14.0:TP=-1.0:LRA=9,alimiter=limit=0.87:level=false,afade=t=in:st=0:d=0.4,afade=t=out:st={TOTAL_DUR - 1.0:.2f}:d=1.0',
        '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        OUT_MP4,
    ]
    ff = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE)
    ts = time.time()
    try:
        for i in range(TOTAL_FRAMES):
            tg = i / FPS
            idx = 0
            for j, st in enumerate(starts):
                if tg >= st:
                    idx = j
            t_loc = tg - starts[idx]
            fr = scenes[idx].frame(t_loc)
            # Smooth cross-dissolve into next scene
            if idx < len(scenes) - 1 and t_loc > (SEG_DURS[idx] - XFADE):
                u = float(ss((t_loc - (SEG_DURS[idx] - XFADE)) / XFADE))
                fr_n = scenes[idx + 1].frame(max(0.0, t_loc - (SEG_DURS[idx] - XFADE)))
                fr = np.clip(fr.astype(np.float32) * (1.0 - u) + fr_n.astype(np.float32) * u, 0, 255).astype(np.uint8)
            if tg < 0.35:
                fr = (fr.astype(np.float32) * float(ss(tg / 0.35))).astype(np.uint8)
            elif tg > TOTAL_DUR - 0.6:
                fr = (fr.astype(np.float32) * float(1.0 - ss((tg - (TOTAL_DUR - 0.6)) / 0.6))).astype(np.uint8)
            ff.stdin.write(fr.tobytes())
            if (i + 1) % 120 == 0 or i == TOTAL_FRAMES - 1:
                print(f'[FRAME] {i + 1}/{TOTAL_FRAMES} ({tg:.1f}s) elapsed={time.time() - ts:.1f}s', flush=True)
    finally:
        ff.stdin.close()
        rc = ff.wait()
        if rc != 0:
            raise RuntimeError(f'ffmpeg exit {rc}')
    print(f'[DONE] {OUT_MP4} ({os.path.getsize(OUT_MP4) / (1024 * 1024):.2f} MB, {TOTAL_DUR}s)')


if __name__ == '__main__':
    main()
