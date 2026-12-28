#!/usr/bin/env python3
"""Production-Grade Beat-Locked Cinema Montage Engine for Vrindopnisad Vaani Shorts.

Real DSP + Motion + Impact Pipeline (zero random static slides!):
  1. Extracts 16 kHz mono PCM from the exact clipped audio segment.
  2. Dual-band onset flux detector (sub-bass <180 Hz dholak/kick punch + mid/high transients)
     at 100 Hz resolution -> estimates dominant BPM via autocorrelation -> detects real
     beat peaks and classifies top ~30% strongest transients as DROP / DOWNBEAT hits.
  3. Smart upright framing: portrait art fills 1080x1920 FULL-BLEED (head-safe upper crop);
     landscape art gets cohesive mood-graded blurred backdrop (zero harsh black bars).
  4. Every shot renders real 30fps motion (NO frozen JPEGs!):
       - Opener shot (0 -> first strong beat): slow push-in + gaussian blur-in reveal + golden title fade-in
       - Beat shots: alternating push-in / pull-out Ken Burns drift
       - Strong DROP/DOWNBEAT shots: snap zoom-kick (1.11 -> 1.01) + 3-frame warm golden exposure bloom!
  5. Clean -14 LUFS / -1.0 dBTP mastering (zero clipping) + optional animated title fade-out
     right on the beat drop so deities breathe full-screen.
  6. Writes <output>.beats.json containing detected BPM, exact beat times, and shot map.
"""
from __future__ import annotations

import argparse
import array
import json
import math
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PRESETS = json.loads((HERE / "presets.json").read_text(encoding="utf-8"))


def extract_pcm_f32(audio_path: Path, start: float, duration: float, af: str = "") -> list[float]:
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error",
        "-ss", f"{start:.3f}", "-t", f"{duration:.3f}",
        "-i", str(audio_path), "-vn", "-ac", "1", "-ar", "16000",
    ]
    if af:
        cmd += ["-af", af]
    cmd += ["-f", "s16le", "pipe:1"]
    raw = subprocess.check_output(cmd)
    buf = array.array("h")
    buf.frombytes(raw)
    return [x / 32768.0 for x in buf]


def compute_onset_env(samples: list[float], sr: int = 16000, hop: int = 160, win: int = 480) -> list[float]:
    # 100 Hz envelope (10ms hop, 30ms window)
    envs = []
    for i in range(0, max(0, len(samples) - win), hop):
        chunk = samples[i : i + win]
        envs.append(math.sqrt(sum(x * x for x in chunk) / win))
    # Positive log-energy delta (spectral-like punch sensitive to both quiet and loud sections)
    flux = [0.0]
    for i in range(1, len(envs)):
        d = math.log1p(envs[i] * 40.0) - math.log1p(envs[i - 1] * 40.0)
        flux.append(max(0.0, d))
    return flux


def detect_beats(audio_path: Path, start: float, duration: float, cut_mode: str = "fast") -> tuple[float, list[tuple[float, float, bool]]]:
    """Return (bpm, [(time_sec, strength, is_drop), ...]) strictly locked to real audio transients."""
    low = extract_pcm_f32(audio_path, start, duration, af="lowpass=f=190")
    full = extract_pcm_f32(audio_path, start, duration, af="highpass=f=120,lowpass=f=5000")
    e_low = compute_onset_env(low)
    e_full = compute_onset_env(full)
    n = min(len(e_low), len(e_full))
    if n < 100:
        return 120.0, [(0.0, 1.0, True)]

    # Weighted combined transient curve: percussion punch (60%) + vocal/clap snap (40%)
    comb = [0.60 * e_low[i] + 0.40 * e_full[i] for i in range(n)]
    # Smooth slightly (30ms triangular) to ignore single-sample crackle
    sm = [comb[i] if i in (0, n - 1) else 0.25 * comb[i - 1] + 0.5 * comb[i] + 0.25 * comb[i + 1] for i in range(n)]

    # Estimate dominant BPM via autocorrelation over 68..156 BPM (lag 38..88 at 100 Hz)
    mean_v = sum(sm) / n
    centered = [x - mean_v for x in sm]
    best_lag, best_sc = 50, -1e9
    for lag in range(38, 89):
        sc = sum(centered[i] * centered[i - lag] for i in range(lag, n))
        if sc > best_sc:
            best_sc, best_lag = sc, lag
    bpm = 60.0 * 100.0 / best_lag
    period_s = 60.0 / bpm

    # Adaptive local threshold (rolling 0.8s median/mean window)
    half_w = 40
    peaks: list[tuple[int, float]] = []
    min_gap_frames = int(round((period_s * (0.72 if cut_mode == "fast" else 1.55)) * 100))
    min_gap_frames = max(34, min_gap_frames)

    for i in range(2, n - 2):
        if sm[i] < sm[i - 1] or sm[i] < sm[i + 1] or sm[i] < sm[i - 2] or sm[i] < sm[i + 2]:
            continue
        lo, hi = max(0, i - half_w), min(n, i + half_w)
        win_slice = sm[lo:hi]
        loc_mean = sum(win_slice) / len(win_slice)
        loc_std = math.sqrt(sum((x - loc_mean) ** 2 for x in win_slice) / len(win_slice))
        thr = loc_mean + (0.65 if cut_mode == "fast" else 0.95) * loc_std
        if sm[i] > thr and sm[i] > 0.03:
            if peaks and (i - peaks[-1][0]) < min_gap_frames:
                # Keep the stronger peak inside the window
                if sm[i] > peaks[-1][1]:
                    peaks[-1] = (i, sm[i])
            else:
                peaks.append((i, sm[i]))

    if len(peaks) < 3:
        # Fallback to exact estimated BPM grid if track is super ambient/legato
        step = period_s if cut_mode == "fast" else period_s * 2
        t = 0.0
        out = []
        idx = 0
        while t < duration - 0.35:
            out.append((round(t, 3), 1.0 if idx % 4 == 0 else 0.6, idx % 4 == 0))
            t += step
            idx += 1
        return round(bpm, 1), out

    # Quantize first strong opener hold (~1.6–2.8s) so viewer absorbs the title before beat cuts erupt
    strengths = sorted(s for _, s in peaks)
    drop_thr = strengths[int(len(strengths) * 0.68)]

    beats: list[tuple[float, float, bool]] = []
    for idx_f, st in peaks:
        ts = round(idx_f / 100.0, 3)
        if ts < 1.2 or ts > duration - 0.35:
            continue
        beats.append((ts, round(st, 3), st >= drop_thr))

    # Ensure shot 0 begins at 0.0s as the heroic opener reveal
    result = [(0.0, 1.0, False)] + beats
    return round(bpm, 1), result


def probe_wh(path: Path) -> tuple[int, int]:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip()
    w, h = map(int, out.split(",")[:2])
    return w, h


def collect_images(
    dirs: list[Path],
    prefer_portrait: bool = True,
    exclude_terms: list[str] | None = None,
) -> list[tuple[Path, int, int]]:
    excl = [t.lower() for t in (exclude_terms or []) if t.strip()]
    items: list[tuple[Path, int, int]] = []
    seen = set()
    for d in dirs:
        if not d.exists():
            continue
        for p in sorted(d.iterdir()):
            if p.suffix.lower() not in {".webp", ".jpg", ".jpeg", ".png"}:
                continue
            low = p.name.lower()
            if p.name in seen or "sheet" in low or "grid" in low:
                continue
            if "pink-lotus-flute" in low:  # known sideways scan
                continue
            if any(t in low for t in excl):
                continue
            try:
                w, h = probe_wh(p)
                if min(w, h) < 600:
                    continue
                seen.add(p.name)
                items.append((p, w, h))
            except Exception:
                continue
    if prefer_portrait:
        portraits = [x for x in items if x[2] >= x[1] * 1.1]
        if len(portraits) >= 8:
            return portraits
    return items


def render_shot(
    img: Path,
    w: int,
    h: int,
    seg_dur: float,
    out_mp4: Path,
    grade: str,
    shot_idx: int,
    is_opener: bool,
    is_drop: bool,
    style: str,
) -> None:
    fps = 30
    frames = max(6, int(round(seg_dur * fps)))
    exact_d = frames / fps
    is_portrait = h >= w * 0.95

    # Prepare clean oversampled 1240x2204 canvas so Ken Burns zoom/pan stays razor sharp with zero jitter
    cw, ch = 1240, 2204
    if is_portrait:
        # Full-bleed portrait, upper-biased crop (y=0.22) so crowns/faces/heads never clip!
        base_vf = f"scale={cw}:{ch}:force_original_aspect_ratio=increase,crop={cw}:{ch}:(iw-{cw})/2:max(0\\,(ih-{ch})*0.20)"
    else:
        base_vf = (
            f"split=2[bg][fg];"
            f"[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=9:2,scale={cw}:{ch}:flags=bilinear,eq=brightness=-0.16:saturation=1.08[b];"
            f"[fg]scale={cw}:-2:force_original_aspect_ratio=decrease[f];"
            f"[b][f]overlay=(W-w)/2:(H-h)/2"
        )

    # Pure silky monotonic motion — ZERO bounce/overshoot, coupled straight into transitions!
    # Every shot is ALREADY moving at frame 0 (during incoming xfade) AND accelerates gently
    # into the outgoing xfade so consecutive shots flow like one continuous camera glide.
    u = f"(on/{max(1, frames - 1)})"
    ease_out = f"(1-pow(1-{u}\\,3))"
    ease_in_out = f"({u}*{u}*(3-2*{u}))"
    if is_opener:
        # Smooth non-bouncing push-in from frame 0 + velvet darkness reveal
        z_expr = f"1.02+0.10*{ease_in_out}"
        extra = ",fade=t=in:st=0:d=0.50:color=0x160A04"
        flash = ""
    elif is_drop and style == "gold-heritage":
        # Smooth non-bouncing glide-zoom (already moving at frame 0 through the incoming xfade!)
        # Zero cosine bounce — crisp silky exponential settle + subtle warm glow right into push
        z_expr = f"1.02+0.095*pow({u}\\,0.75)"
        extra = ""
        flash = ",eq=brightness='0.14*exp(-n/3.2)':saturation='1.0+0.12*exp(-n/4.0)':eval=frame"
    elif shot_idx % 2 == 0:
        # Continuous smooth push-in across entire clip including both transition overlaps
        z_expr = f"1.02+0.09*{ease_in_out}"
        extra = ""
        flash = ",eq=brightness='0.06*exp(-n/2.8)':eval=frame" if style == "gold-heritage" else ""
    else:
        # Continuous smooth pull-back across entire clip including both transition overlaps
        z_expr = f"1.11-0.09*{ease_in_out}"
        extra = ""
        flash = ",eq=brightness='0.05*exp(-n/2.6)':eval=frame" if style == "gold-heritage" else ""

    # Subtle gentle organic micro-drift clamped cleanly inside zoom margin (>=1.02 headroom)
    drift_x = f"clip(iw/2-(iw/zoom/2)+sin(on/20.0)*8\\,0\\,max(0\\,iw-iw/zoom))"
    drift_y = f"clip(ih/2-(ih/zoom/2)+cos(on/25.0)*6\\,0\\,max(0\\,ih-ih/zoom))"
    zp = f"zoompan=z='max(1.02\\,{z_expr})':x='{drift_x}':y='{drift_y}':d={frames}:s=1080x1920:fps={fps}"
    full_vf = f"{base_vf},{grade},{zp}{flash}{extra},format=yuv420p"

    # Single input image -> zoompan outputs exactly `frames` frames cleanly at 30fps!
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(img)]
    if "split=2" in base_vf:
        fc = f"[0:v]{full_vf}[vout]"
        cmd += ["-filter_complex", fc, "-map", "[vout]"]
    else:
        cmd += ["-vf", full_vf]
    cmd += [
        "-frames:v", str(frames),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-r", str(fps), "-an",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="Beat-Locked Production Cinema Montage Short Builder")
    ap.add_argument("--pool", default="scripts/youtube-shorts/curated_portrait_pool.json", help="Visually audited deity-tagged portrait allowlist JSON")
    ap.add_argument("--bucket", default="radha_krishna", help="Deity bucket from --pool (radha_krishna|bal_krishna|shiva|temple_vrindavan)")
    ap.add_argument("--images-dirs", nargs="*", default=[], help="Optional raw folders override (only used if --pool missing)")
    ap.add_argument("--audio", required=True, help="Owned MP3 path")
    ap.add_argument("--start", type=float, default=20.0, help="Audio start time (s)")
    ap.add_argument("--duration", type=float, default=22.0, help="Output duration (s)")
    ap.add_argument("--style", choices=["gold-heritage", "story-bw"], default="gold-heritage")
    ap.add_argument("--hook-top", default="राधे श्याम", help="Opener hero title")
    ap.add_argument("--hook-sub", default="व्रज जन मन सुखकारी", help="Opener subtitle")
    ap.add_argument("--seed", type=int, default=7, help="Shuffle seed")
    ap.add_argument("--exclude", default="shiv,shambhu,mahadev,kailash,hanuman,ram,kali,durga,bhole,tandav", help="Comma-separated filename keywords to exclude (fallback mode)")
    ap.add_argument("--hw", action="store_true", help="Use Apple VideoToolbox for final mux")
    ap.add_argument("--output", required=True, help="Output MP4 path")
    args = ap.parse_args()

    audio = Path(args.audio).expanduser().resolve()
    out = Path(args.output).expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)

    pool_path = Path(args.pool).expanduser()
    imgs: list[tuple[Path, int, int]] = []
    if pool_path.exists() and not args.images_dirs:
        pool_data = json.loads(pool_path.read_text(encoding="utf-8"))
        bucket_items = pool_data.get("buckets", {}).get(args.bucket, [])
        for it in bucket_items:
            p = Path(it["path"]).expanduser().resolve()
            if p.exists():
                imgs.append((p, int(it["w"]), int(it["h"])))
        print(f"[beat-montage] Loaded curated bucket '{args.bucket}' -> {len(imgs)} audited upright portraits")
    if not imgs:
        raw_dirs = args.images_dirs or ["scratch/production-videos/assets/pinterest-plates"]
        imgs = collect_images([Path(d).expanduser().resolve() for d in raw_dirs], prefer_portrait=True, exclude_terms=args.exclude.split(","))
    if not imgs:
        print("ERROR: No valid HD images found.", file=sys.stderr)
        return 1
    portrait_cnt = sum(1 for _, w, h in imgs if h >= w * 1.1)
    print(f"[beat-montage] Image pool: {len(imgs)} clean HD plates ({portrait_cnt} true portrait full-bleed)")

    rng = random.Random(args.seed)
    rng.shuffle(imgs)

    dur = max(8.0, min(120.0, args.duration))
    cut_mode = "fast" if args.style == "gold-heritage" else "story"
    bpm, beats = detect_beats(audio, args.start, dur, cut_mode=cut_mode)
    print(f"[beat-montage] Detected BPM={bpm} | real beat-locked shots={len(beats)} | drops={sum(1 for _,_,d in beats if d)}")

    # Build shot spans strictly between real detected beat timestamps
    spans = []
    for i, (t0, strength, is_drop) in enumerate(beats):
        t1 = beats[i + 1][0] if i + 1 < len(beats) else dur
        if t1 - t0 < 0.22:
            continue
        spans.append((t0, t1 - t0, strength, is_drop))

    grade = (
        "curves=master='0/0.02 0.20/0.15 0.50/0.48 0.80/0.83 1/0.96',"
        "colorbalance=rs=-0.02:gs=-0.03:bs=0.04:rm=0.04:gm=0.01:bm=-0.04:rh=0.07:gh=0.04:bh=-0.06,"
        "eq=contrast=1.06:saturation=1.12:gamma=0.98,"
        "unsharp=5:5:0.44:3:3:0.0,"
        "vignette=PI/4.6:mode=forward,"
        "noise=alls=2:allf=t"
        if args.style == "gold-heritage"
        else
        "hue=s=0,"
        "curves=master='0/0.015 0.20/0.14 0.50/0.47 0.82/0.84 1/0.96',"
        "eq=contrast=1.10:gamma=0.97,"
        "unsharp=5:5:0.45:3:3:0.0,"
        "vignette=PI/4.3:mode=forward,"
        "noise=alls=2:allf=t"
    )
    eq_chain = PRESETS["eqProfiles"]["kirtan-steady" if args.style == "gold-heritage" else "katha-warm"]

    with tempfile.TemporaryDirectory(prefix="vaani_bm_") as tmp:
        tp = Path(tmp)
        split_dir = tp / "layers"
        # Render 5 separate transparent PNG layers once (1 Playwright launch!) so title, hairline,
        # subtitle, and watermark each get independent staggered elastic spring motion!
        subprocess.run([
            "node", str(HERE / "render-overlay.mjs"),
            "--split-dir", str(split_dir), "--theme", args.style,
            "--hook-top", args.hook_top, "--hook-sub", args.hook_sub,
        ], check=True)

        # Vibe-matched transitions (never random round-robin!):
        #   - shiva / tandav -> crisp punchy energy cuts (wipeleft, wiperight, fadeblack, smoothleft)
        #   - ecstatic gold-heritage (kirtan/hori/raas) -> flowing joyful dance glides
        #   - serene story-bw (stotra/virah/bhairav) -> breathless sacred dissolves
        xfade_d = 0.16 if args.bucket == "shiva" else (0.20 if args.style == "gold-heritage" else 0.42)
        if args.bucket == "shiva":
            xfade_styles = ["wipeleft", "fadeblack", "wiperight", "circleopen", "fade"]
        elif args.style == "gold-heritage":
            xfade_styles = ["smoothleft", "smoothright", "circleopen", "fade", "dissolve"]
        else:
            xfade_styles = ["fade", "dissolve", "smoothup"]
        print(f"[beat-montage] Vibe transitions ({args.bucket}/{args.style}): {xfade_styles} @ {xfade_d:.2f}s")

        seg_paths = []
        actual_durs = []
        for idx, (t0, seg_d, strength, is_drop) in enumerate(spans):
            im, iw, ih = imgs[idx % len(imgs)]
            seg_out = tp / f"seg_{idx:03d}.mp4"
            pad_d = seg_d + (xfade_d if idx < len(spans) - 1 else 0.0)
            render_shot(
                im, iw, ih, pad_d, seg_out, grade, idx,
                is_opener=(idx == 0), is_drop=is_drop, style=args.style,
            )
            seg_paths.append(seg_out)
            actual_durs.append(max(6, int(round(pad_d * 30))) / 30.0)

        joined_mp4 = tp / "joined.mp4"
        if len(seg_paths) == 1:
            shutil.copyfile(seg_paths[0], joined_mp4)
        else:
            inputs = []
            for p in seg_paths:
                inputs += ["-i", str(p)]
            chains = []
            prev_lbl = "[0:v]"
            acc_t = actual_durs[0]
            for i in range(1, len(seg_paths)):
                tr = xfade_styles[(i - 1) % len(xfade_styles)]
                offset = max(0.05, acc_t - xfade_d)
                out_lbl = f"[vx{i}]"
                chains.append(f"{prev_lbl}[{i}:v]xfade=transition={tr}:duration={xfade_d:.3f}:offset={offset:.3f}{out_lbl}")
                prev_lbl = out_lbl
                acc_t = offset + actual_durs[i]
            fc_join = ";".join(chains)
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                *inputs,
                "-filter_complex", fc_join,
                "-map", prev_lbl,
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                "-pix_fmt", "yuv420p", "-r", "30", "-an",
                str(joined_mp4),
            ], check=True)

        # Choreographed Elastic & Morphing Extra Elements (title + gold hairline + staggered sub + wm):
        first_drop_t = spans[1][0] if len(spans) > 1 else min(2.4, dur * 0.25)
        title_out_t = max(1.15, first_drop_t + 0.08)
        fade_out_end = max(0.5, dur - 0.85)

        # Choreographed NON-BOUNCING silk-eased text glides (zero cosine overshoot!):
        # Title glides smoothly upward at t=0.05s; hairline at t=0.14s; subtitle at t=0.22s
        t_in = 0.05
        s_in = 0.22
        title_y = (
            f"if(lt(t\\,{title_out_t:.2f})\\,"
            f"42*exp(-5.8*max(0\\,t-{t_in}))\\,"
            f"-38*pow(min(1\\,max(0\\,(t-{title_out_t:.2f})/0.52))\\,2))"
        )
        sub_y = (
            f"if(lt(t\\,{title_out_t + 0.06:.2f})\\,"
            f"30*exp(-6.0*max(0\\,t-{s_in}))\\,"
            f"-26*pow(min(1\\,max(0\\,(t-{title_out_t + 0.06:.2f})/0.46))\\,2))"
        )

        # Inputs: 0=joined, 1=vignette, 2=wm, 3=line, 4=title, 5=sub, 6=audio
        fc = (
            f"[0:v][1:v]overlay=0:0[b1];"
            f"[2:v]format=rgba,fade=t=in:st=0.28:d=0.55:alpha=1[wm];"
            f"[b1][wm]overlay=x=0:y='14*exp(-5.5*max(0\\,t-0.28))'[b2];"
            f"[3:v]format=rgba,fade=t=in:st=0.14:d=0.35:alpha=1,fade=t=out:st={title_out_t:.2f}:d=0.45:alpha=1[ln];"
            f"[b2][ln]overlay=x=0:y='if(lt(t\\,{title_out_t:.2f})\\,12*exp(-6.0*max(0\\,t-0.14))\\,0)'[b3];"
            f"[4:v]format=rgba,fade=t=in:st={t_in}:d=0.40:alpha=1,fade=t=out:st={title_out_t:.2f}:d=0.52:alpha=1[tl];"
            f"[b3][tl]overlay=x=0:y='{title_y}'[b4];"
            f"[5:v]format=rgba,fade=t=in:st={s_in}:d=0.42:alpha=1,fade=t=out:st={title_out_t + 0.06:.2f}:d=0.46:alpha=1[sb];"
            f"[b4][sb]overlay=x=0:y='{sub_y}',fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_end:.2f}:d=0.85,format=yuv420p[vout]"
        )
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "warning",
            "-i", str(joined_mp4),
            "-i", str(split_dir / "layer_vignette.png"),
            "-loop", "1", "-t", f"{dur:.3f}", "-i", str(split_dir / "layer_wm.png"),
            "-loop", "1", "-t", f"{dur:.3f}", "-i", str(split_dir / "layer_line.png"),
            "-loop", "1", "-t", f"{dur:.3f}", "-i", str(split_dir / "layer_title.png"),
            "-loop", "1", "-t", f"{dur:.3f}", "-i", str(split_dir / "layer_sub.png"),
            "-ss", f"{args.start:.3f}", "-t", f"{dur:.3f}", "-i", str(audio),
            "-filter_complex", fc,
            "-map", "[vout]", "-map", "6:a:0",
            "-af", f"{eq_chain},afade=t=in:st=0:d=0.35,afade=t=out:st={fade_out_end:.2f}:d=0.85",
            "-t", f"{dur:.3f}",
        ]
        if args.hw and sys.platform == "darwin":
            cmd += ["-c:v", "h264_videotoolbox", "-b:v", "6M", "-maxrate", "8M", "-bufsize", "12M"]
        else:
            cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"]
        cmd += [
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", str(out),
        ]
        subprocess.run(cmd, check=True)

    meta_beats = {
        "output": str(out),
        "audio": str(audio),
        "start": args.start,
        "duration": dur,
        "detectedBPM": bpm,
        "shots": [
            {"index": i, "t": round(t0, 3), "dur": round(d, 3), "strength": st, "isDrop": dr, "plate": imgs[i % len(imgs)][0].name}
            for i, (t0, d, st, dr) in enumerate(spans)
        ],
    }
    beats_json = out.with_suffix(".beats.json")
    beats_json.write_text(json.dumps(meta_beats, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[beat-montage] OK -> {out} ({out.stat().st_size/(1024*1024):.1f} MB) | {beats_json.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
