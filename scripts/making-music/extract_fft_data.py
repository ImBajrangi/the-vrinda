#!/usr/bin/env python3
"""Extract real 64-band log-spaced FFT spectrum + bass/mid/high envelopes from Dawn Over Yamuna."""
import json
import os
import subprocess
import numpy as np

AUD = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a'
OUT = '/Users/sakhi/code/vrindopnisad/scratch/making-music/visualizer-gallery/fft_data.json'
START_S = 14.0
DUR_S = 24.0
FPS = 30
SR = 48000
N_BANDS = 64

os.makedirs(os.path.dirname(OUT), exist_ok=True)
raw = subprocess.check_output([
    'ffmpeg', '-v', 'error', '-ss', str(START_S), '-t', str(DUR_S + 0.15),
    '-i', AUD, '-ac', '1', '-ar', str(SR), '-f', 'f32le', 'pipe:1',
])
samples = np.frombuffer(raw, dtype=np.float32)
n_frames = int(round(DUR_S * FPS))
win_n = 2048
hop = SR / FPS
hann = np.hanning(win_n).astype(np.float32)
freqs = np.fft.rfftfreq(win_n, 1.0 / SR)

edges = np.geomspace(45.0, 9500.0, N_BANDS + 1)
bins = []
for i in range(N_BANDS):
    idx = np.where((freqs >= edges[i]) & (freqs < edges[i + 1]))[0]
    bins.append(idx if len(idx) else np.array([int(np.argmin(np.abs(freqs - 0.5 * (edges[i] + edges[i + 1]))))]))

b_idx = np.where((freqs >= 45) & (freqs < 170))[0]
m_idx = np.where((freqs >= 170) & (freqs < 2200))[0]
h_idx = np.where((freqs >= 2200) & (freqs < 9500))[0]

raw_bands = np.zeros((n_frames, N_BANDS), np.float32)
bass = np.zeros(n_frames, np.float32)
mid = np.zeros(n_frames, np.float32)
high = np.zeros(n_frames, np.float32)

for f in range(n_frames):
    c = int(round(f * hop))
    i0 = c - win_n // 2
    chunk = np.zeros(win_n, np.float32)
    s0, s1 = max(0, i0), min(len(samples), i0 + win_n)
    if s1 > s0:
        chunk[s0 - i0:s1 - i0] = samples[s0:s1]
    spec = np.abs(np.fft.rfft(chunk * hann)) / (win_n * 0.12)
    for j in range(N_BANDS):
        tilt = 0.72 + 1.45 * (j / (N_BANDS - 1)) ** 0.8
        raw_bands[f, j] = float(np.sqrt(np.mean(spec[bins[j]] ** 2))) * tilt
    bass[f] = float(np.sqrt(np.mean(spec[b_idx] ** 2)))
    mid[f] = float(np.sqrt(np.mean(spec[m_idx] ** 2)))
    high[f] = float(np.sqrt(np.mean(spec[h_idx] ** 2)))

ref = max(1e-5, float(np.percentile(raw_bands, 97)))
norm = np.power(np.clip(raw_bands / ref, 0.0, 1.35), 0.72)

cur = np.zeros(N_BANDS, np.float32)
sm = np.zeros_like(norm)
for f in range(n_frames):
    k = np.where(norm[f] > cur, 0.56, 0.20).astype(np.float32)
    cur = cur + (norm[f] - cur) * k
    sm[f] = np.clip(np.convolve(np.pad(cur, 1, mode='edge'), [0.16, 0.68, 0.16], mode='valid'), 0.0, 1.0)

def sm1(a, atk=0.5, rel=0.16):
    p = max(1e-5, float(np.percentile(a, 96)))
    n = np.clip(np.power(np.clip(a / p, 0.0, 1.4), 0.78), 0.0, 1.0)
    out = np.zeros_like(n)
    v = 0.0
    for i in range(len(n)):
        v += (n[i] - v) * (atk if n[i] > v else rel)
        out[i] = v
    return out

bs, md, hi = sm1(bass), sm1(mid), sm1(high)
peak_f = int(np.argmax(bs * 0.55 + md * 0.45))

with open(OUT, 'w') as fp:
    json.dump({
        'fps': FPS, 'start_s': START_S, 'dur_s': DUR_S, 'peak_f': peak_f,
        'bands': np.round(sm, 4).tolist(),
        'bass': np.round(bs, 4).tolist(),
        'mid': np.round(md, 4).tolist(),
        'high': np.round(hi, 4).tolist(),
    }, fp)
print(f'[FFT OK] {n_frames} frames, peak_f={peak_f} (t={START_S + peak_f / FPS:.2f}s) -> {OUT}')
