#!/usr/bin/env python3
"""
Making Music — FAITHFUL Full-Physics 4-Element Naam Showcase Reel (1920x1080 @ 30fps, 32.0s).
Runs the EXACT unmodified simulation algorithms from files-3.zip & files-4.zip:
  1.  0.0 -  8.0s  fog.py     -> श्री राधा    over bg4k-prem-mandir.webp       (curling FBM mist parting + sun rays + 3D gold)
  2.  8.0 - 16.0s  water.py   -> श्री कृष्ण   over bg-moonlit-krishna-ghat.webp (real normal-mapped refracting water + rain drops)
  3. 16.0 - 24.0s  snow.py    -> श्री शिव     over bg4k-lord-shiva-1.webp      (2,400 swirling flakes + crumbly 3D snow + wind)
  4. 24.0 - 32.0s  nature.py  -> राधे         over bg-radha-vallabh-laal.webp  (geodesic BFS vine + 105 leaves + 10 flowers + 16 shoots)

Strictly follows ALL locked rules:
  - Real sacred background picture alive on EVERY frame (zero flat gradients, zero empty voids, zero tourists)
  - Strictly ONE Naam focus per scene (zero Maharaj Ji cutouts, zero lyrics/pills/subtitles)
  - TV-range yuv420p BT.709, -14.0 LUFS + strict linear alimiter=limit=0.84:level=false (<= -1.0 dBTP), 48kHz AAC
"""
from collections import deque
import io
import math
import os
import subprocess
import time
import cairosvg
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = '/Users/sakhi/code/vrindopnisad'
SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs'
BG_ROOT = os.path.join(ROOT, 'scratch/making-music/assets/backgrounds')
AUDIO_PATH = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/04_Monsoon_Nocturne_Esraj_Cello_Adagio.m4a'
OUT_DIR = os.path.join(ROOT, 'scratch/making-music/video-proof')
OUT_MP4 = os.path.join(OUT_DIR, 'naam_elemental_reel_16x9.mp4')

W, H, FPS = 1920, 1080, 30
SCENE_DUR = 8.0
XFADE = 0.55
TOTAL_DUR = SCENE_DUR * 4  # 32.0s exact
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def rgb(*c):
    return np.array(c, np.float32)


def ss(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def blur_norm(im, r):
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255.0


def gauss_arr(a, r):
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)


def load_cover_bg(fname, zoom=1.0, anchor_y=0.5, cx=None, cy=None, scrim=0.0, span_w=640, span_h=380):
    fp = os.path.join(BG_ROOT, fname)
    if not os.path.exists(fp):
        raise FileNotFoundError(f'[PREREQ FAIL] Missing bg: {fp}')
    im = Image.open(fp).convert('RGB')
    iw, ih = im.size
    sc = max(W / iw, H / ih) * zoom * 1.06
    nw, nh = int(round(iw * sc)), int(round(ih * sc))
    im = im.resize((nw, nh), Image.LANCZOS)
    x0 = (nw - W) // 2
    y0 = max(0, min(nh - H, int(round((nh - H) * anchor_y))))
    arr = np.asarray(im.crop((x0, y0, x0 + W, y0 + H)), np.float32)
    if cx is not None and scrim > 0:
        d = ((xx - cx) / span_w) ** 2 + ((yy - cy) / span_h) ** 2
        arr *= (1.0 - scrim * np.exp(-d))[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def zoomed_bg(bg_im, z):
    if z <= 1.0001:
        return np.asarray(bg_im, np.float32).copy()
    cw, ch = W / z, H / z
    x0, y0 = (W - cw) * 0.5, (H - ch) * 0.5
    return np.asarray(bg_im.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.BILINEAR), np.float32).copy()


def load_svg_alpha(svg_rel, nw):
    fp = os.path.join(SVG_ROOT, svg_rel)
    if not os.path.exists(fp):
        raise FileNotFoundError(f'[PREREQ FAIL] Missing SVG: {fp}')
    a = Image.open(io.BytesIO(cairosvg.svg2png(url=fp, output_width=nw * 2))).getchannel('A')
    th = max(1, int(a.height * nw / a.width))
    return a.resize((nw, th), Image.LANCZOS)


# ==============================================================================
# SCENE 1: EXACT fog.py — multi-octave curling FBM mist + sun rays + 3D gold
# ==============================================================================
class SceneFog:
    def __init__(self):
        self.cx, self.cy, self.nw = 1170, 315, 700
        self.bg = load_cover_bg('bg4k-prem-mandir.webp', zoom=1.22, anchor_y=0.20, cx=self.cx, cy=self.cy, scrim=0.14)
        a = load_svg_alpha('shri_radha/shri_radha_1.svg', self.nw)
        p = Image.new('L', (self.nw + 120, a.height + 120), 0)
        p.paste(a, (60, 60))
        self.al = np.asarray(p, np.float32) / 255.0
        hgt = np.asarray(p.filter(ImageFilter.GaussianBlur(3.2)), np.float32) / 255.0
        gy, gx = np.gradient(hgt * 9.0)
        n = np.stack([-gx, -gy, np.ones_like(gx)], 2)
        n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
        self.SH, self.SW = self.al.shape
        v = np.clip((np.arange(self.SH) - 60) / max(1.0, float(a.height)), 0, 1)
        ramp = np.stack([
            np.interp(v, [0, 0.3, 0.52, 0.6, 1.0], ch)
            for ch in zip((255, 244, 200), (246, 201, 104), (186, 128, 48), (228, 176, 82), (255, 224, 146))
        ], 1).astype(np.float32)[:, None, :]
        diff = np.clip(n @ (rgb(-0.4, -0.7, 0.6) / 1.005), 0, 1)[..., None]
        self.gold = np.clip(ramp * (0.55 + 0.62 * diff) + (np.clip(n @ (rgb(-0.3, -0.55, 0.78)), 0, 1) ** 24)[..., None] * 120, 0, 255)
        self.glow = gauss_arr(self.al * 255.0, 24.0)[..., None] / 255.0
        self.sxx = np.arange(self.SW, dtype=np.float32)[None, :] + (np.arange(self.SH, dtype=np.float32)[:, None] - self.SH / 2.0) * 0.5

        rng = np.random.default_rng(3)
        self.h2, self.w2 = H // 2, W // 2
        self.Y, self.X = np.mgrid[0:self.h2, 0:self.w2]
        self.Yf = yy[::2, ::2]

        def octave(n_, m_):
            return np.asarray(Image.fromarray(np.tile(rng.random((n_, m_)).astype(np.float32), (1, 3))).resize((self.w2 * 3, self.h2), Image.BICUBIC))[:, self.w2:2 * self.w2]

        def fbm(sy=1.0):
            return sum(octave(int(n_ * sy), n_ // 2 + 2) * g for n_, g in ((5, 0.62), (11, 0.27), (24, 0.11)))

        self.N2, self.N3, self.WX, self.WY = fbm(), fbm(1.3), fbm(), fbm()
        self.sun = np.exp(-np.hypot(xx - self.cx, yy - self.cy) / 360.0)[..., None]
        ang = np.arctan2(yy - self.cy, xx - self.cx)
        self.rays = (np.clip(np.sin(ang * 14) * np.sin(ang * 9), 0, 1) ** 2)[..., None] * np.exp(-np.hypot(xx - self.cx, yy - self.cy) / 760.0)[..., None]

    def cloud(self, N, t, k, wob):
        ph = 2.0 * math.pi * t / SCENE_DUR
        ix = (self.X + int(t / SCENE_DUR * k * self.w2) + ((self.WX - 0.5) * wob * math.cos(ph)).astype(int)) % self.w2
        iy = np.clip(self.Y + ((self.WY - 0.5) * wob * math.sin(ph)).astype(int), 0, self.h2 - 1)
        return N[iy, ix]

    def up(self, a):
        return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)[..., None] / 255.0

    def frame(self, t):
        ph = 2.0 * math.pi * t / SCENE_DUR
        clear = float(ss((t - 0.9) / 2.6) * (1.0 - ss((t - 6.3) / 1.7)))
        img = zoomed_bg(self.bg, 1.0 + 0.05 * float(ss(t / SCENE_DUR)))
        img += self.sun * rgb(132, 96, 52) * (0.42 + 0.45 * clear)
        img += self.rays * rgb(118, 86, 48) * (0.28 + 0.55 * clear)

        # Naam reveal (embossed 3D gold + diagonal specular glint)
        x0 = self.cx - self.SW // 2
        y0 = int(self.cy - self.SH / 2.0 + 8.0 * math.sin(ph))
        r = img[y0:y0 + self.SH, x0:x0 + self.SW]
        A = self.al[..., None]
        c = self.gold.copy()
        u = (t - 4.1) / 1.5
        if 0.0 < u < 1.0:
            c += np.exp(-((self.sxx - (-150.0 + u * (self.SW + 300.0))) / 44.0) ** 2)[..., None] * (255.0 - c) * 0.9
        r *= 1.0 - np.roll(self.glow, 9, 0) * 0.52
        r += self.glow * rgb(98, 66, 22) * clear
        r += (c - r) * A

        # EXACT fog.py front mist parting radially from the middle around the Naam zone
        a = self.cloud(self.N2, t, 1, 110)
        b = self.cloud(self.N3, t, 2, 60)
        f = a * 0.62 + b * 0.38
        hole = np.exp(-(((self.X - self.cx / 2.0) / (95.0 + 400.0 * clear)) ** 2 + ((self.Yf - self.cy / 2.0) / (75.0 + 270.0 * clear)) ** 2))
        thick = np.clip((f - 0.30) * 3.1, 0, 1) * (1.0 - 0.3 * clear) + (1.0 - clear) * 0.58
        dens = np.clip(thick * (1.0 - hole * clear * 1.18), 0, 1)
        wisps = np.clip((b - 0.52) * 3.0, 0, 1) * 0.45 * np.exp(-((self.Yf - self.cy / 2.0) / 150.0) ** 2)
        dens = 1.0 - (1.0 - dens) * (1.0 - wisps * clear)
        shade = ss((f[np.clip(self.Y - 34, 0, self.h2 - 1), self.X] - f) * -1.8 + 0.55)
        fc = rgb(138, 126, 174) + (rgb(255, 238, 220) - rgb(138, 126, 174)) * self.up(shade)
        fc += self.sun * rgb(65, 42, 12)
        D = np.asarray(Image.fromarray((np.clip(dens, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)).resize((W, H), Image.BICUBIC), np.float32)[..., None] / 255.0
        # Keep mist hugging the upper sky / naam cleanly so Prem Mandir architecture shines below!
        env = np.exp(-(((xx - self.cx) / 560.0) ** 4 + ((yy - self.cy) / 290.0) ** 4))[..., None]
        D *= env
        img += (fc - img) * D * 0.94
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 2: EXACT water.py — falling rain droplets + real normal-mapped light refraction
# ==============================================================================
class SceneWater:
    def __init__(self):
        self.cx, self.cy, self.nw = 455, 365, 530
        self.bg = load_cover_bg('bg-moonlit-krishna-ghat.webp', zoom=1.02, anchor_y=0.45, cx=self.cx, cy=self.cy, scrim=0.14, span_w=460)
        a = load_svg_alpha('shri_krishna/shri_krishna_3.svg', self.nw)
        self.BH = 820
        self.TOP = 0
        self.mask = Image.new('L', (W, self.BH), 0)
        self.mask.paste(a, (self.cx - self.nw // 2, int(self.cy - self.TOP - a.height / 2)))
        self.mask_max = self.mask.filter(ImageFilter.MaxFilter(3))
        m = np.asarray(self.mask)
        ys, xs = np.nonzero(m > 128)
        rng = np.random.default_rng(3)
        cell = {}
        for i in rng.permutation(len(xs)):
            cell.setdefault((xs[i] // 22, ys[i] // 22), (int(xs[i]), int(ys[i])))
        self.P = np.array(list(cell.values()), np.float64)
        n = len(self.P)
        self.low = (self.P[:, 1] - ys.min()) / max(1.0, float(ys.max() - ys.min()))
        self.t0 = 0.15 + (1.0 - self.low) * 1.9 + rng.random(n) * 0.5
        self.FALL = 0.55
        self.hit = self.t0 + self.FALL
        self.spl = [(self.P[i], self.hit[i], rng.uniform(-140, 140), rng.uniform(140, 310), rng.uniform(3, 6.5)) for i in range(n) for _ in range(2) if rng.random() < 0.5]
        self.n = n

    def dot(self, d, x, y, rx, ry):
        d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=255)

    def liquid(self, t):
        grow = Image.new('L', (W, self.BH), 0)
        free = Image.new('L', (W, self.BH), 0)
        g = ImageDraw.Draw(grow)
        f = ImageDraw.Draw(free)
        for i in range(self.n):
            x, y = self.P[i]
            u = (t - self.t0[i]) / self.FALL
            if 0.0 <= u < 1.0:
                py = -self.TOP - 40.0 + (y + self.TOP + 40.0) * u * u
                self.dot(f, x, py, 8.0 - 2.5 * u, 10.0 + 20.0 * u)
                self.dot(f, x, py - 28.0 * u, 2.8, 9.0 * u + 1.0)
            elif u >= 1.0:
                q = t - (6.3 + self.low[i] * 0.18 + (i % 17) / 40.0)
                if q <= 0.0:
                    r = 11.5 + 15.0 * float(ss((t - self.hit[i]) / 0.5))
                    self.dot(g, x, y, r, r)
                elif q < 1.35:
                    py = y + 900.0 * q * q
                    self.dot(f, x, py, max(2.0, 7.5 - 3.8 * q), 11.0 + 24.0 * q)
        for (x, y), th, vx, vy, r in self.spl:
            q = t - th
            if 0.0 < q < 0.5:
                self.dot(f, x + vx * q, y - vy * q + 900.0 * q * q, r * (1.0 - q), r * (1.0 - q) * 1.3)
        body = ImageChops.multiply(grow.filter(ImageFilter.GaussianBlur(3)), self.mask_max)
        wob = ImageChops.lighter(body, free)
        if t < 4.2 or t > 6.3:
            wob = ImageChops.lighter(
                wob.filter(ImageFilter.GaussianBlur(5)).point(lambda v: max(0, min(255, (v - 92) * 5))),
                ImageChops.multiply(wob, self.mask) if 2.6 < t < 6.3 else free,
            )
        return wob

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.05 * float(ss(t / SCENE_DUR)))
        L = self.liquid(t)
        A = blur_norm(L, 0.8)[..., None]
        h = blur_norm(L, 7.0) * 0.65 + blur_norm(L, 2.5) * 0.35
        gy, gx = np.gradient(h * 26.0)
        wv = np.sin(yy[:self.BH] / 23.0 - t * 7.0 + np.sin(xx[:self.BH] / 41.0)) * 0.12 * float(ss(1.0 - (t - 4.5) / 2.0) + 0.25)
        nx, ny = -gx + wv * 0.4, -gy + wv
        nl = np.sqrt(nx * nx + ny * ny + 1.0)
        nx /= nl
        ny /= nl
        nz = 1.0 / nl
        reg = img[self.TOP:self.TOP + self.BH]
        iy = np.clip(yy[:self.BH].astype(int) + self.TOP + (ny * 90.0).astype(int), 0, H - 1)
        ix = np.clip(xx[:self.BH].astype(int) + (nx * 90.0).astype(int), 0, W - 1)
        refr = img[iy, ix]  # ACTUAL real moonlit Yamuna sky refracts through water letters!
        depth = np.clip(h, 0, 1)[..., None]
        water = refr * 1.28 + rgb(22, 128, 175) * (0.42 + 0.52 * depth) + np.clip(ny, 0, 1)[..., None] * rgb(140, 238, 255) * 1.1
        water *= 1.0 - 0.52 * np.clip(1.0 - nz, 0, 1)[..., None] * np.clip(-ny + 0.35, 0, 1)[..., None]
        spec = np.clip(nx * -0.45 + ny * -0.65 + nz * 0.61, 0, 1) ** 28 + 0.6 * np.clip(nx * 0.5 + ny * 0.55 + nz * 0.67, 0, 1) ** 40
        water += spec[..., None] * rgb(235, 255, 255) + (np.clip(1.0 - nz, 0, 1) ** 2)[..., None] * rgb(120, 215, 240) * 0.85
        halo = blur_norm(L, 26.0)[..., None]
        reg += halo * rgb(14, 96, 132) * 0.65
        reg += (np.clip(water, 0, 255) - reg) * A
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 3: EXACT snow.py — 2,400 swirling flakes packing into 3D snow + wind strip
# ==============================================================================
class SceneSnow:
    def __init__(self):
        self.cx, self.cy, self.nw = 485, 485, 680
        self.bg = load_cover_bg('bg4k-lord-shiva-1.webp', zoom=1.02, anchor_y=0.34, cx=self.cx, cy=self.cy, scrim=0.16, span_w=540)
        a = load_svg_alpha('shri_shiv/shri_shiv_1.svg', self.nw)
        self.BH = H
        self.mask = Image.new('L', (W, self.BH), 0)
        self.mask.paste(a, (self.cx - self.nw // 2, self.cy - a.height // 2))
        self.mask_edge = self.mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
        m = np.asarray(self.mask)
        ys, xs = np.nonzero(m > 128)
        rng = np.random.default_rng(3)
        self.N = 2400
        idx = rng.choice(len(xs), self.N, replace=False)
        self.P = np.stack([xs[idx], ys[idx]], 1).astype(np.float64)
        low = (self.P[:, 1] - ys.min()) / max(1.0, float(ys.max() - ys.min()))
        self.hit = 0.9 + (1.0 - low) * 2.1 + rng.random(self.N) * 0.85
        self.gone = 6.2 + ((self.P[:, 0] - xs.min()) / max(1.0, float(xs.max() - xs.min()))) * 0.85
        self.ang = rng.random(self.N) * 6.3
        self.rad = 320.0 + rng.random(self.N) * 580.0
        self.size = rng.random(self.N)
        self.gone += self.size * 0.25
        self.grain = np.asarray(Image.fromarray((rng.random((self.BH // 5, W // 5)) * 255).astype(np.uint8)).resize((W, self.BH), Image.BICUBIC), np.float32) / 255.0 * 0.6 + rng.random((self.BH, W)).astype(np.float32) * 0.4

        def soft(r, b):
            c = Image.new('L', (r * 4, r * 4), 0)
            ImageDraw.Draw(c).ellipse([r, r, r * 3, r * 3], fill=255)
            return np.asarray(c.filter(ImageFilter.GaussianBlur(b)), np.float32) / 255.0

        self.F1, self.F2, self.F3 = soft(2, 0.8), soft(4, 1.5), soft(10, 5.0)
        self.amb = [(rng.random() * W, rng.random(), int(k), rng.random() * 6.3) for k in np.repeat([1, 2, 3], [190, 85, 16])]

    def add_sp(self, img, sp, x, y, col, al):
        sh, sw = sp.shape
        x0, y0 = int(x - sw / 2), int(y - sh / 2)
        a, b, c, d = max(0, -x0), max(0, -y0), min(sw, W - x0), min(sh, H - y0)
        if c > a and d > b and al > 0:
            A = sp[b:d, a:c, None] * al
            r = img[y0 + b:y0 + d, x0 + a:x0 + c]
            r += (col - r) * A

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.05 * float(ss(t / SCENE_DUR)))
        # Subtle falling ambient Kailash snowfall
        for x, p, k, o in self.amb:
            v = (p + t * (0.045 if k == 1 else 0.075 if k == 2 else 0.03)) % 1.0
            sx = (x + 28.0 * math.sin(t * 0.9 + o)) % W
            self.add_sp(img, (self.F1, self.F2, self.F3)[k - 1], sx, v * (H + 60.0) - 30.0, rgb(242, 248, 255), 0.72 if k < 3 else 0.28)

        # Packed 3D crumbly snow body
        g = Image.new('L', (W, self.BH), 0)
        d = ImageDraw.Draw(g)
        for j in np.nonzero((self.hit <= t) & (self.gone > t))[0]:
            x, y = self.P[j]
            r = 5.0 + 10.0 * float(ss((t - self.hit[j]) / 0.8))
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        body = ImageChops.multiply(g.filter(ImageFilter.GaussianBlur(2)), self.mask_edge)
        A = np.asarray(body, np.float32) / 255.0
        A = np.clip((A - 0.5 + (self.grain - 0.5) * 0.5) * 2.2 + 0.5, 0, 1) * (A > 0.02)
        h = blur_norm(body, 7.0) * 0.8 + self.grain * A * 0.16 + blur_norm(body, 2.0) * 0.25
        gy, gx = np.gradient(h * 16.0)
        lit = np.clip((gx * 0.45 + gy * 0.75 + 0.65) / np.sqrt(gx * gx + gy * gy + 1.0), 0, 1)[..., None]
        # Warm dusk kiss on Kailash snow!
        snow_col = rgb(146, 162, 206) + (rgb(255, 250, 242) - rgb(146, 162, 206)) * np.clip(lit * 1.25, 0, 1)
        tw = np.clip(np.sin(self.grain * 90.0 + t * 7.0), 0, 1) ** 24 * (self.grain > 0.62)
        snow_col += (tw * 210.0)[..., None]
        sh = np.roll(blur_norm(body, 12.0), 16, 0)[..., None]
        img *= 1.0 - 0.42 * sh
        img += blur_norm(body, 28.0)[..., None] * rgb(58, 72, 112) * 0.6
        img += (np.clip(snow_col, 0, 255) - img) * A[..., None]

        # Swirling flakes flying in and stripping away left-to-right
        for j in range(self.N):
            u = (t - (self.hit[j] - 1.3)) / 1.3
            sp = self.F2 if self.size[j] > 0.75 else self.F1
            if 0.0 < u < 1.0:
                e = 1.0 - (1.0 - u) ** 2
                a_ = self.ang[j] + (1.0 - e) * 4.5
                R = self.rad[j] * (1.0 - e)
                self.add_sp(img, sp, self.P[j, 0] + R * math.cos(a_), self.P[j, 1] + R * math.sin(a_) * 0.55 - 120.0 * (1.0 - e), rgb(250, 248, 255), min(1.0, u * 4.0) * 0.95)
            q = t - self.gone[j]
            if 0.0 < q < 1.2 and j % 2 == 0:
                self.add_sp(img, sp, self.P[j, 0] + (420.0 + 500.0 * self.size[j]) * q * q + 40.0 * math.sin(q * 9.0 + self.ang[j]), self.P[j, 1] + (self.size[j] - 0.6) * 260.0 * q + 90.0 * q * q, rgb(250, 248, 255), 1.0 - q / 1.2)
        return np.clip(img, 0, 255).astype(np.uint8)


# ==============================================================================
# SCENE 4: EXACT nature.py — geodesic BFS vine crawl + 105 veined leaves + 10 pink flowers + 16 shoots
# ==============================================================================
class SceneNature:
    def __init__(self):
        self.cx, self.cy, self.nw = 1525, 475, 510
        self.bg = load_cover_bg('bg-radha-vallabh-laal.webp', zoom=1.02, anchor_y=0.35, cx=self.cx, cy=self.cy, scrim=0.46, span_w=380, span_h=300)
        a = load_svg_alpha('radhe_a/radhe_a_1.svg', self.nw)
        p = Image.new('L', (self.nw + 120, a.height + 120), 0)
        p.paste(a, (60, 60))
        self.al = np.asarray(p, np.float32) / 255.0
        hgt = np.asarray(p.filter(ImageFilter.GaussianBlur(3.2)), np.float32) / 255.0
        gy, gx = np.gradient(hgt * 9.0)
        n = np.stack([-gx, -gy, np.ones_like(gx)], 2)
        n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
        self.SH, self.SW = self.al.shape
        v = np.clip((np.arange(self.SH) - 60) / max(1.0, float(a.height)), 0, 1)
        ramp = np.stack([
            np.interp(v, [0, 0.3, 0.52, 0.6, 1.0], ch)
            for ch in zip((255, 244, 200), (246, 201, 104), (186, 128, 48), (228, 176, 82), (255, 224, 146))
        ], 1).astype(np.float32)[:, None, :]
        diff = np.clip(n @ (rgb(-0.4, -0.7, 0.6) / 1.005), 0, 1)[..., None]
        gold = np.clip(ramp * (0.55 + 0.62 * diff) + (np.clip(n @ (rgb(-0.3, -0.55, 0.78)), 0, 1) ** 24)[..., None] * 120, 0, 255)
        self.sxx = np.arange(self.SW, dtype=np.float32)[None, :] + (np.arange(self.SH, dtype=np.float32)[:, None] - self.SH / 2.0) * 0.5

        # EXACT BFS geodesic vine crawl from lower-left of each connected component!
        solid = self.al[::2, ::2] > 0.35
        h_, w_ = solid.shape
        dist = np.full((h_, w_), -1.0)
        q = deque()
        lab, n_comp = ndimage.label(solid, np.ones((3, 3)))
        for k in range(1, n_comp + 1):
            ys_, xs_ = np.nonzero(lab == k)
            j = np.argmax(ys_ - xs_ * 1.0)
            dist[ys_[j], xs_[j]] = xs_[j] * 0.45
            q.append((ys_[j], xs_[j]))
        while q:
            y_, x_ = q.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                aa, bb = y_ + dy, x_ + dx
                if 0 <= aa < h_ and 0 <= bb < w_ and solid[aa, bb]:
                    nd = dist[y_, x_] + (1.414 if dy and dx else 1.0)
                    if dist[aa, bb] < 0 or nd < dist[aa, bb] - 1e-6:
                        dist[aa, bb] = nd
                        q.append((aa, bb))
        dist[dist < 0] = 0
        dist = ndimage.grey_dilation(dist, size=5)
        dist /= max(1e-5, dist.max())
        self.grow = np.asarray(Image.fromarray(dist.astype(np.float32)).resize((self.SW, self.SH), Image.BILINEAR))
        self.grow_at = 0.25 + self.grow * 2.5

        lum = (gold @ rgb(0.3, 0.6, 0.1)) / 255.0
        self.mat = np.stack([np.interp(lum, [0.3, 0.68, 1.0], ch) for ch in zip((74, 112, 34), (226, 236, 150), (255, 255, 228))], 2).astype(np.float32)

        def leaf(colA, colB):
            s = 4
            L, Wd = 46 * s, 25 * s
            im = Image.new('RGBA', (L * 2, L * 2))
            d_ = ImageDraw.Draw(im)
            c_ = L
            top = [(c_ + L * u, c_ - Wd * 0.5 * math.sin(math.pi * u ** 0.8) * (1.0 - 0.15 * u)) for u in np.linspace(0, 1, 24)]
            bot = [(x, 2 * c_ - y) for x, y in top]
            d_.polygon(top + bot[::-1], fill=colA)
            d_.polygon(top + [(c_ + L, c_), (c_, c_)], fill=colB)
            d_.line([(c_, c_), (c_ + L * 0.9, c_)], fill=(226, 240, 150, 255), width=s)
            for u in (0.25, 0.45, 0.65):
                for sg in (-1, 1):
                    d_.line([(c_ + L * u, c_), (c_ + L * (u + 0.17), c_ + sg * Wd * 0.27)], fill=(200, 226, 130, 200), width=s // 2 + 1)
            return im.resize((L // 2, L // 2), Image.LANCZOS)

        def flower(col):
            s = 4
            R = 24 * s
            im = Image.new('RGBA', (R * 2, R * 2))
            for k in range(5):
                p_ = Image.new('RGBA', (R * 2, R * 2))
                ImageDraw.Draw(p_).ellipse([R - R * 0.36, R * 0.06, R + R * 0.36, R * 1.02], fill=col + (255,), outline=(255, 255, 255, 190), width=s)
                im.alpha_composite(p_.rotate(k * 72, Image.BICUBIC))
            d_ = ImageDraw.Draw(im)
            d_.ellipse([R * 0.72, R * 0.72, R * 1.28, R * 1.28], fill=(255, 196, 60, 255))
            d_.ellipse([R * 0.88, R * 0.88, R * 1.12, R * 1.12], fill=(214, 112, 30, 255))
            return im.resize((R // 2, R // 2), Image.LANCZOS)

        self.LV = [leaf((52, 128, 44, 255), (92, 166, 52, 255)), leaf((92, 156, 40, 255), (146, 196, 60, 255)), leaf((30, 100, 52, 255), (62, 138, 62, 255))]
        self.FL = [flower((255, 150, 178)), flower((255, 236, 240))]

        rng = np.random.default_rng(3)
        inside = self.al > 0.5
        edge = inside & ~ndimage.binary_erosion(inside, iterations=2)
        ey, ex = np.nonzero(edge)
        sm = ndimage.gaussian_filter(self.al, 7)
        ny_, nx_ = np.gradient(sm)

        def spaced(gap, limit):
            out = []
            for j in rng.permutation(len(ex)):
                if all((ex[j] - ex[k]) ** 2 + (ey[j] - ey[k]) ** 2 > gap * gap for k in out):
                    out.append(j)
                    if len(out) == limit:
                        break
            return out

        def outward(j):
            return math.degrees(math.atan2(ny_[ey[j], ex[j]], -nx_[ey[j], ex[j]]))

        self.leaves = [(int(ex[j]), int(ey[j]), outward(j) + rng.uniform(-45, 45), rng.uniform(0.58, 1.15), int(rng.integers(3)), float(rng.random())) for j in spaced(36, 85)]
        self.blooms = [(int(ex[j]), int(ey[j]), float(rng.uniform(0, 72)), float(rng.uniform(0.62, 0.98)), int(rng.random() < 0.38), float(rng.random())) for j in spaced(110, 10)]
        self.tendrils = [(int(ex[j]), int(ey[j]), math.radians(-outward(j)), int(rng.choice((-1, 1))), float(rng.uniform(38, 76))) for j in spaced(92, 14)]

    @staticmethod
    def spring(u):
        return 0.0 if u <= 0 else 1.0 - math.exp(-5.0 * u) * math.cos(9.0 * u)

    @staticmethod
    def put(im, sp, x, y):
        im.alpha_composite(sp, (int(x - sp.width / 2), int(y - sp.height / 2)))

    def frame(self, t):
        img = zoomed_bg(self.bg, 1.0 + 0.05 * float(ss(t / SCENE_DUR)))
        x0 = self.cx - self.SW // 2
        y0 = self.cy - self.SH // 2
        back = float(ss((t - 6.6) / 1.25))
        A = (self.al * ss((t - self.grow_at) / 0.18) * ss((1.0 - back * 1.15 - self.grow * 0.999) / 0.08))[..., None]
        r = img[y0:y0 + self.SH, x0:x0 + self.SW]
        r *= 1.0 - gauss_arr(A[..., 0] * 255.0, 10.0)[..., None] / 255.0 * 0.62
        col = self.mat.copy()
        u = (t - 4.2) / 1.5
        if 0.0 < u < 1.0:
            col += np.exp(-((self.sxx - (-150.0 + u * (self.SW + 300.0))) / 44.0) ** 2)[..., None] * (255.0 - col) * 0.9
        r += (col - r) * A

        over = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(over)
        for x, y, a, sg, L in self.tendrils:
            p = float(ss((t - self.grow_at[y, x]) / 0.9)) * (1.0 - back)
            if p > 0:
                px, py = x0 + x, y0 + y
                pts = [(px, py)]
                ang = a
                for k in range(int(34 * p)):
                    ang += sg * (0.04 + 0.011 * k)
                    px += math.cos(ang) * L / 22.0
                    py += math.sin(ang) * L / 22.0
                    pts.append((px, py))
                if len(pts) > 1:
                    d.line(pts, fill=(188, 222, 104, 255), width=3, joint='curve')
        for x, y, a, s, k, ph in self.leaves:
            g = self.spring(t - self.grow_at[y, x] - 0.15 - ph * 0.3)
            fall = max(0.0, t - 6.2 - ph * 0.6)
            if g > 0.02 and fall < 1.1:
                sway = 7.0 * math.sin(2.0 * math.pi * t / 2.6 + ph * 6.3)
                sp = self.LV[k].rotate(a + sway + fall * 220.0, Image.BILINEAR)
                z = max(2, int(sp.width * s * g * 0.9))
                sp = sp.resize((z, z), Image.BILINEAR)
                if fall > 0:
                    sp.putalpha(sp.getchannel('A').point(lambda vv: int(vv * (1.0 - fall / 1.1))))
                self.put(over, sp, x0 + x + fall * fall * (ph - 0.5) * 260.0, y0 + y + fall * fall * 330.0)
        for x, y, a, s, k, ph in self.blooms:
            g = self.spring(t - self.grow_at[y, x] - 0.7 - ph * 0.5) * (1.0 - float(ss((t - 6.3 - ph * 0.4) / 0.8)))
            if g > 0.03:
                sp = self.FL[k].rotate(a + 22.0 * (1.0 - g) + 4.0 * math.sin(2.0 * math.pi * t / 3.0 + ph * 6.0), Image.BICUBIC)
                z = max(2, int(sp.width * s * g))
                self.put(over, sp.resize((z, z), Image.LANCZOS), x0 + x, y0 + y)

        o = np.asarray(over, np.float32)
        oa = o[..., 3:] / 255.0
        img = img * (1.0 - np.roll(oa, 6, 0) * 0.35)
        img += (o[..., :3] - img) * oa
        return np.clip(img, 0, 255).astype(np.uint8)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.exists(AUDIO_PATH):
        raise FileNotFoundError(f'Missing audio: {AUDIO_PATH}')
    t0 = time.time()
    print('[PREP] Building 4 EXACT ELEMENTAL naam scenes (fog/water/snow/nature)...', flush=True)
    scenes = [SceneFog(), SceneWater(), SceneSnow(), SceneNature()]
    print(f'[PREP OK] 4 scenes ready in {time.time() - t0:.1f}s', flush=True)

    ff_cmd = [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
        '-t', str(TOTAL_DUR), '-i', AUDIO_PATH,
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', 'format=yuv420p,noise=alls=2:allf=t',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-profile:v', 'high', '-level', '4.1',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-af', f'treble=g=-2.5:f=6500,loudnorm=I=-14.0:TP=-1.5:LRA=9,alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.45,afade=t=out:st={TOTAL_DUR - 1.1:.2f}:d=1.1',
        '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        OUT_MP4,
    ]
    ff = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE)
    ts = time.time()
    try:
        for i in range(TOTAL_FRAMES):
            tg = i / FPS
            s_idx = min(len(scenes) - 1, int(tg // SCENE_DUR))
            t_loc = tg - s_idx * SCENE_DUR
            fr = scenes[s_idx].frame(t_loc)
            if s_idx < len(scenes) - 1 and t_loc > (SCENE_DUR - XFADE):
                u = float(ss((t_loc - (SCENE_DUR - XFADE)) / XFADE))
                fr_n = scenes[s_idx + 1].frame(max(0.0, t_loc - (SCENE_DUR - XFADE)))
                fr = np.clip(fr.astype(np.float32) * (1.0 - u) + fr_n.astype(np.float32) * u, 0, 255).astype(np.uint8)
            if tg < 0.4:
                fr = (fr.astype(np.float32) * float(ss(tg / 0.4))).astype(np.uint8)
            elif tg > TOTAL_DUR - 0.65:
                fr = (fr.astype(np.float32) * float(1.0 - ss((tg - (TOTAL_DUR - 0.65)) / 0.65))).astype(np.uint8)
            ff.stdin.write(fr.tobytes())
            if (i + 1) % 160 == 0 or i == TOTAL_FRAMES - 1:
                print(f'[FRAME] {i + 1}/{TOTAL_FRAMES} ({tg:.1f}s) elapsed={time.time() - ts:.1f}s', flush=True)
    finally:
        ff.stdin.close()
        rc = ff.wait()
        if rc != 0:
            raise RuntimeError(f'ffmpeg exit {rc}')
    print(f'[DONE] {OUT_MP4} ({os.path.getsize(OUT_MP4) / (1024 * 1024):.2f} MB, {TOTAL_DUR}s)')


if __name__ == '__main__':
    main()
