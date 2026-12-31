#!/usr/bin/env python3
"""
Real-FFT Sacred Gold Music Visualizer (3 Styles: horizon | lotus_wave | halo).
Decodes actual track PCM (48 kHz mono f32le via ffmpeg), computes per-frame Hann-windowed
FFT across logarithmic devotional frequency bands (Bass/Tabla 45-180Hz -> Mid/Bansuri-Sitar
180-2400Hz -> Air/Manjira-Santoor 2400-9000Hz) with asymmetric liquid attack/release smoothing.

Design principles (100% locked rules):
  - Enhances the frame gracefully; NEVER overpowers or blocks deity faces
  - Pure metallic antique-gold gradient (#FFF8E1 -> #F5C451 -> #B97614) + soft warm bloom
  - Zero neon rainbow EDM slop, zero boxes/pills, zero harsh jitter
  - TV-range yuv420p BT.709, 30fps, 48kHz AAC, strict <= -1.0 dBTP (alimiter=limit=0.84:level=false)
"""
import math
import os
import subprocess
import sys
import time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = '/Users/sakhi/code/vrindopnisad'
BG_ROOT = os.path.join(ROOT, 'scratch/making-music/assets/backgrounds')
OUT_DIR = os.path.join(ROOT, 'scratch/making-music/visualizer-proof')
AUD_DEFAULT = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a'
BG_DEFAULT = os.path.join(BG_ROOT, 'bg-moonlit-krishna-lake.webp')
WM_PNG = os.path.join(ROOT, 'scratch/making-music/production/cards/watermark_1920.png')

W, H, FPS = 1920, 1080, 30
SR = 48000


def ss(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def decode_audio_bands(audio_path, start_s, dur_s, n_half=28):
    """Extract true per-frame log-spaced FFT magnitudes + bass/mid/high envelopes."""
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-ss', str(start_s), '-t', str(dur_s + 0.15),
        '-i', audio_path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', 'pipe:1',
    ])
    samples = np.frombuffer(raw, dtype=np.float32)
    n_frames = int(round(dur_s * FPS))
    win_n = 2048
    hop = SR / FPS
    hann = np.hanning(win_n).astype(np.float32)
    freqs = np.fft.rfftfreq(win_n, 1.0 / SR)

    # Logarithmic devotional band edges (45 Hz -> 8800 Hz)
    edges = np.geomspace(45.0, 8800.0, n_half + 1)
    bins = [np.where((freqs >= edges[i]) & (freqs < edges[i + 1]))[0] for i in range(n_half)]
    # Fallback nearest bin for tight low-freq bands
    for i, b in enumerate(bins):
        if len(b) == 0:
            bins[i] = np.array([int(np.argmin(np.abs(freqs - 0.5 * (edges[i] + edges[i + 1]))))])

    raw_bands = np.zeros((n_frames, n_half), np.float32)
    bass_env = np.zeros(n_frames, np.float32)
    mid_env = np.zeros(n_frames, np.float32)
    high_env = np.zeros(n_frames, np.float32)
    b_idx = np.where((freqs >= 45) & (freqs < 170))[0]
    m_idx = np.where((freqs >= 170) & (freqs < 2200))[0]
    h_idx = np.where((freqs >= 2200) & (freqs < 9000))[0]

    for f in range(n_frames):
        center = int(round(f * hop))
        i0 = center - win_n // 2
        i1 = i0 + win_n
        chunk = np.zeros(win_n, np.float32)
        s0, s1 = max(0, i0), min(len(samples), i1)
        if s1 > s0:
            chunk[s0 - i0:s1 - i0] = samples[s0:s1]
        spec = np.abs(np.fft.rfft(chunk * hann)) / (win_n * 0.12)
        for j in range(n_half):
            # Subtle tilt boost so treble/bansuri sparkle dances naturally beside bass
            tilt = 0.72 + 1.35 * (j / max(1, n_half - 1)) ** 0.85
            raw_bands[f, j] = float(np.sqrt(np.mean(spec[bins[j]] ** 2))) * tilt
        bass_env[f] = float(np.sqrt(np.mean(spec[b_idx] ** 2)))
        mid_env[f] = float(np.sqrt(np.mean(spec[m_idx] ** 2)))
        high_env[f] = float(np.sqrt(np.mean(spec[h_idx] ** 2)))

    # Robust 97th-percentile normalization + gentle compression for rich musical dynamic range
    ref = max(1e-5, float(np.percentile(raw_bands, 97)))
    norm = np.clip(raw_bands / ref, 0.0, 1.35)
    norm = np.power(norm, 0.72)

    def norm_env(arr):
        p = max(1e-5, float(np.percentile(arr, 96)))
        return np.clip(np.power(np.clip(arr / p, 0.0, 1.4), 0.78), 0.0, 1.0)

    # Liquid asymmetric attack/release smoothing (snappy on beat hits, graceful settle)
    smooth = np.zeros_like(norm)
    cur = np.zeros(n_half, np.float32)
    for f in range(n_frames):
        tgt = norm[f]
        coeff = np.where(tgt > cur, 0.52, 0.18).astype(np.float32)
        cur = cur + (tgt - cur) * coeff
        # Gentle spatial neighbor blend for silky harmonic waves across adjacent pillars
        sm = np.convolve(np.pad(cur, 1, mode='edge'), [0.18, 0.64, 0.18], mode='valid')
        smooth[f] = np.clip(sm, 0.0, 1.0)

    def smooth1d(arr, atk=0.45, rel=0.14):
        out = np.zeros_like(arr)
        v = 0.0
        for i in range(len(arr)):
            k = atk if arr[i] > v else rel
            v += (arr[i] - v) * k
            out[i] = v
        return out

    return smooth, smooth1d(norm_env(bass_env)), smooth1d(norm_env(mid_env)), smooth1d(norm_env(high_env))


def build_base_bg(bg_path, anchor_y=0.5):
    im = Image.open(bg_path).convert('RGB')
    iw, ih = im.size
    sc = max(W / iw, H / ih) * 1.06
    nw, nh = int(round(iw * sc)), int(round(ih * sc))
    im = im.resize((nw, nh), Image.LANCZOS)
    x0 = (nw - W) // 2
    y0 = max(0, min(nh - H, int(round((nh - H) * anchor_y))))
    arr = np.asarray(im.crop((x0, y0, x0 + W, y0 + H)), np.float32)
    # Soft feather scrim strictly behind the bottom acoustic horizon so gold bars glow cleanly
    yy = np.arange(H, dtype=np.float32)[:, None, None]
    veil = np.clip((yy - 800.0) / 280.0, 0.0, 1.0) ** 1.4 * 0.42
    arr = arr * (1.0 - veil)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def draw_horizon_pillars(base_arr, bands_f, bass_f, high_f, t):
    """
    Style 1: 'Golden Horizon Bansuri Pillars'
    55 ultra-slender rounded antique-gold capsules mirrored left/right from center (bass center ->
    mids dancing outwards -> treble sparkle tips), resting on a whisper-thin horizon line with
    soft Yamuna-water downward reflection.
    """
    img = base_arr.copy()
    n_half = len(bands_f)
    # Mirror symmetric array: outer treble <- mids <- bass center -> mids -> outer treble
    vals = np.concatenate([bands_f[::-1], bands_f[1:]])  # 55 bars
    n_bars = len(vals)
    cx = W // 2
    base_y = 978
    total_w = 790
    step = total_w / max(1, n_bars - 1)
    bar_w = 6
    max_h = 98

    # Supersample 2x overlay strictly in the bottom band (super fast & razor crisp!)
    band_top, band_h = 805, 275
    ov = Image.new('RGBA', (W * 2, band_h * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)

    # Whisper-thin golden horizon hairline breathing slightly with bass
    line_al = int(68 + 62 * bass_f)
    lx0 = int((cx - total_w * 0.56) * 2)
    lx1 = int((cx + total_w * 0.56) * 2)
    ly = int((base_y - band_top) * 2)
    d.line([(lx0, ly), (lx1, ly)], fill=(255, 232, 168, line_al), width=2)

    # Central glowing diya-dot anchor responding to sub-bass thump
    dot_r = int((4.5 + 3.5 * bass_f) * 2)
    d.ellipse([cx * 2 - dot_r, ly - dot_r, cx * 2 + dot_r, ly + dot_r], fill=(255, 244, 200, int(170 + 80 * bass_f)))

    for i, v in enumerate(vals):
        # Natural gentle bell taper toward edges so ends kiss the horizon gracefully
        pos = (i - (n_bars - 1) / 2.0) / ((n_bars - 1) / 2.0)
        taper = math.cos(pos * math.pi * 0.44) ** 0.72
        h_px = max(4.0, (0.05 + v * 0.95) * max_h * taper + bass_f * 10.0 * math.exp(-pos * pos * 5.0))
        x = (cx + (i - (n_bars - 1) / 2.0) * step) * 2
        bw = bar_w
        # Upper liquid-gold rounded pillar
        r_g = int(255)
        g_g = int(200 + 44 * min(1.0, v))
        b_g = int(96 + 110 * min(1.0, v ** 1.4))
        al = int(175 + 78 * min(1.0, v))
        d.rounded_rectangle([x - bw, ly - int(h_px * 2) - 4, x + bw, ly - 4], radius=bw, fill=(r_g, g_g, b_g, al))
        # Subtle water reflection mirroring gently downward (28% opacity, shorter!)
        rh = h_px * 0.44
        ral = int(52 + 48 * min(1.0, v))
        d.rounded_rectangle([x - bw, ly + 5, x + bw, ly + 5 + int(rh * 2)], radius=bw, fill=(246, 198, 98, ral))
        # Delicate pearl spark tip on loud instrument transients
        if v > 0.58 and (abs(pos) > 0.15):
            tip_y = ly - int(h_px * 2) - 14 - int(high_f * 8)
            tr = 4
            d.ellipse([x - tr, tip_y - tr, x + tr, tip_y + tr], fill=(255, 250, 224, int((v - 0.55) * 420)))

    ov_sm = ov.resize((W, band_h), Image.LANCZOS)
    # Soft warm golden bloom behind the pillars (true light, zero muddy box!)
    gl = ov_sm.filter(ImageFilter.GaussianBlur(8))
    gl_a = np.asarray(gl, np.float32)
    ov_a = np.asarray(ov_sm, np.float32)

    reg = img[band_top:band_top + band_h]
    ga = (gl_a[..., 3:4] / 255.0) * (0.55 + 0.30 * bass_f)
    reg[:] = np.clip(reg + gl_a[..., :3] * ga * 0.85, 0, 255)
    oa = ov_a[..., 3:4] / 255.0
    reg[:] = reg * (1.0 - oa) + ov_a[..., :3] * oa
    return np.clip(img, 0, 255).astype(np.uint8)


def draw_lotus_wave(base_arr, bands_f, bass_f, high_f, t):
    """
    Style 2: 'Sacred Lotus Silk Wave'
    Two counter-flowing continuous liquid-gold acoustic ribbons (bass/mid smooth spline + delicate
    upper harmonic silk thread) floating calmly across the bottom horizon + Yamuna reflection.
    """
    img = base_arr.copy()
    vals = np.concatenate([bands_f[::-1], bands_f[1:]])
    band_top, band_h = 805, 275
    ov = Image.new('RGBA', (W * 2, band_h * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)

    cx = W // 2
    base_y = (972 - band_top) * 2
    span = 880
    xs = np.linspace(cx - span / 2, cx + span / 2, len(vals))
    pos = np.linspace(-1.0, 1.0, len(vals))
    env = np.cos(pos * math.pi * 0.5) ** 1.15

    # Ribbon 1: Upper sculpted silk wave
    pts1 = [(x * 2, base_y - (0.04 + v * 0.96) * 182.0 * e * (0.85 + 0.2 * math.sin(i * 0.55 - t * 4.0))) for i, (x, v, e) in enumerate(zip(xs, vals, env))]
    # Ribbon 2: Soft mirrored inner echo wave
    pts2 = [(x * 2, base_y - (0.02 + v * 0.62) * 126.0 * e) for x, v, e in zip(xs, vals, env)]
    # Lower subtle reflection wave
    pts_r = [(x * 2, base_y + (0.02 + v * 0.40) * 86.0 * e) for x, v, e in zip(xs, vals, env)]

    # Filled warm translucent gold silk body
    poly = [(xs[0] * 2, base_y)] + pts1 + [(xs[-1] * 2, base_y)]
    d.polygon(poly, fill=(246, 198, 92, int(36 + 30 * bass_f)))
    d.line(pts_r, fill=(246, 196, 92, int(62 + 34 * bass_f)), width=3, joint='curve')
    d.line(pts2, fill=(255, 224, 140, int(118 + 60 * bass_f)), width=4, joint='curve')
    d.line(pts1, fill=(255, 248, 214, int(210 + 44 * bass_f)), width=6, joint='curve')
    d.line([(int((cx - span * 0.54) * 2), base_y), (int((cx + span * 0.54) * 2), base_y)], fill=(255, 232, 168, int(68 + 48 * bass_f)), width=2)

    ov_sm = ov.resize((W, band_h), Image.LANCZOS)
    gl = ov_sm.filter(ImageFilter.GaussianBlur(9))
    gl_a = np.asarray(gl, np.float32)
    ov_a = np.asarray(ov_sm, np.float32)
    reg = img[band_top:band_top + band_h]
    ga = (gl_a[..., 3:4] / 255.0) * (0.62 + 0.30 * bass_f)
    reg[:] = np.clip(reg + gl_a[..., :3] * ga * 0.85, 0, 255)
    oa = ov_a[..., 3:4] / 255.0
    reg[:] = reg * (1.0 - oa) + ov_a[..., :3] * oa
    return np.clip(img, 0, 255).astype(np.uint8)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'  # stills | horizon | lotus_wave | all
    os.makedirs(OUT_DIR, exist_ok=True)
    start_s = 14.0
    dur_s = 18.0
    bands, bass, mid, high = decode_audio_bands(AUD_DEFAULT, start_s, dur_s, n_half=28)
    bg_im = build_base_bg(BG_DEFAULT, anchor_y=0.5)
    wm = Image.open(WM_PNG).convert('RGBA') if os.path.exists(WM_PNG) else None

    # Save side-by-side peak-beat stills for quick visual review (compressed WebP!)
    if mode in ('stills', 'all'):
        peak_f = int(np.argmax(bass * 0.6 + mid * 0.4))
        base_np = np.asarray(bg_im, np.float32)
        for name, fn in (('horizon', draw_horizon_pillars), ('lotus_wave', draw_lotus_wave)):
            fr = fn(base_np, bands[peak_f], float(bass[peak_f]), float(high[peak_f]), peak_f / FPS)
            im = Image.fromarray(fr)
            if wm:
                im.alpha_composite(wm) if im.mode == 'RGBA' else im.paste(wm, (0, 0), wm)
            png = os.path.join(OUT_DIR, f'viz_compare_{name}.png')
            webp = os.path.join(OUT_DIR, f'viz_compare_{name}.webp')
            im.save(png)
            subprocess.run(['cwebp', '-quiet', '-q', '86', png, '-o', webp], check=True)
            os.remove(png)
            print(f'[STILL] {webp} (peak_t={peak_f / FPS + start_s:.2f}s)')

    # Render real-time 18s animated MP4 proof synced directly to Dawn Over Yamuna audio!
    if mode in ('horizon', 'lotus_wave', 'all'):
        style = 'horizon' if mode == 'all' else mode
        draw_fn = draw_horizon_pillars if style == 'horizon' else draw_lotus_wave
        out_mp4 = os.path.join(OUT_DIR, f'viz_proof_{style}_16x9.mp4')
        n_frames = int(round(dur_s * FPS))
        ff = subprocess.Popen([
            'ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
            '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
            '-ss', str(start_s), '-t', str(dur_s), '-i', AUD_DEFAULT,
            '-map', '0:v:0', '-map', '1:a:0',
            '-vf', 'format=yuv420p,noise=alls=2:allf=t',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
            '-profile:v', 'high', '-level', '4.1',
            '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
            '-af', f'treble=g=-2.5:f=6500,loudnorm=I=-14.5:TP=-1.5:LRA=9,alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.4,afade=t=out:st={dur_s - 0.8:.2f}:d=0.8',
            '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
            '-movflags', '+faststart',
            out_mp4,
        ], stdin=subprocess.PIPE)
        t0 = time.time()
        for f in range(n_frames):
            t = f / FPS
            # Subtle breathing background zoom (1.0 -> 1.045) + gentle bass aura brightness pulse (+3%)!
            z = 1.0 + 0.045 * float(ss(t / dur_s)) + 0.006 * float(bass[f])
            cw, ch = W / z, H / z
            x0, y0 = (W - cw) * 0.5, (H - ch) * 0.5
            bg_fr = np.asarray(bg_im.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.BILINEAR), np.float32)
            bg_fr = np.clip(bg_fr * (1.0 + 0.03 * float(bass[f])), 0, 255)
            fr = draw_fn(bg_fr, bands[f], float(bass[f]), float(high[f]), t)
            if wm is not None:
                im = Image.fromarray(fr)
                im.paste(wm, (0, 0), wm)
                fr = np.asarray(im, np.uint8)
            ff.stdin.write(fr.tobytes())
        ff.stdin.close()
        if ff.wait() != 0:
            raise RuntimeError('ffmpeg failed')
        sz = os.path.getsize(out_mp4) / (1024 * 1024)
        print(f'[VIDEO] {out_mp4} ({sz:.2f} MB, {dur_s}s, {time.time() - t0:.1f}s)')


if __name__ == '__main__':
    main()
