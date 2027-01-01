#!/usr/bin/env python3
"""Composite silky NON-BOUNCING animated Devanagari lyric captions onto a finished Short MP4.

Features:
- Uses ONLY verified SRT cues shifted to [clip_start, clip_start + clip_dur]
- Single Playwright launch renders all cue PNGs in Laila 600-700 with sunlit gold keywords
- Smooth monotonic glide entrance (+28px -> 0px via exp(-6.8*dt)), calm hold, smooth upward
  exit (0px -> -20px + fade-out) — ZERO cosine bounce!
- Preserves original audio stream (-c:a copy) and BT.709 color-space tags

Usage:
  python3 scripts/youtube-shorts/add_animated_captions.py \
    --input scratch/shorts/auto/w7-01-radha-naam-ki-tek-mahakirtan.mp4 \
    --srt scratch/production-videos/80-hamarein-mayi-radha-naam-ki-tek-mahakirtan.srt \
    --clip-start 32.0 --hw \
    --output scratch/shorts/auto/w7-01-animated-captions.mp4
"""
from __future__ import annotations

import argparse
import colorsys
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent


def sample_relative_outline(mp4: Path, ts: float, bottom_px: int) -> tuple[str, str]:
    """Sample real RGB behind caption zone at timestamp `ts`, returning rich deep relative outline + soft aura."""
    y_top = max(0, min(1680, 1920 - bottom_px - 190))
    try:
        raw = subprocess.check_output([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{ts:.2f}", "-i", str(mp4),
            "-vf", f"crop=760:220:160:{y_top},scale=1:1",
            "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
        ])
        if len(raw) >= 3:
            r, g, b = raw[0] / 255.0, raw[1] / 255.0, raw[2] / 255.0
            h, l, s = colorsys.rgb_to_hls(r, g, b)
            # Rich deep relative shade of the scene's own hue (never flat muddy black!)
            # Shift golden-yellow hues slightly warmer toward mahogany/umber so they stay regal, never olive!
            hue = h
            if 0.11 <= h <= 0.22:
                hue = max(0.04, h - 0.065)
            out_s = min(0.92, max(0.58, s * 1.38))
            out_l = 0.13
            or_, og_, ob_ = colorsys.hls_to_rgb(hue, out_l, out_s)
            # Soft warm/relative atmospheric glow tint
            gr_, gg_, gb_ = colorsys.hls_to_rgb(h, min(0.72, max(0.52, l * 1.15)), min(0.85, max(0.45, s * 1.1)))
            return f"{int(or_*255)}, {int(og_*255)}, {int(ob_*255)}", f"{int(gr_*255)}, {int(gg_*255)}, {int(gb_*255)}"
    except Exception:
        pass
    return "58, 22, 6", "244, 186, 65"


def parse_ts(ts: str) -> float:
    h, m, s_ms = ts.strip().split(":")
    s, ms = s_ms.replace(".", ",").split(",")
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def probe_dur(mp4: Path) -> float:
    return float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp4)],
            text=True,
        ).strip()
    )


def parse_srt_window(srt_path: Path, clip_start: float, clip_dur: float, min_start_offset: float = 2.4) -> list[dict]:
    raw = srt_path.read_text(encoding="utf-8", errors="ignore")
    blocks = re.split(r"\r?\n\r?\n", raw.strip())
    end_abs = clip_start + clip_dur
    cues = []
    idx = 1
    for blk in blocks:
        lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
        if len(lines) < 2:
            continue
        ti = 1 if "-->" in lines[1] else (0 if "-->" in lines[0] else -1)
        if ti < 0:
            continue
        a, b = lines[ti].split("-->")
        t0, t1 = parse_ts(a), parse_ts(b)
        if t1 <= clip_start + min_start_offset or t0 >= end_abs - 0.5:
            continue
        txt_lines = [ln for ln in lines[ti + 1 :] if ln]
        if not txt_lines:
            continue
        rel0 = max(min_start_offset, t0 - clip_start)
        rel1 = min(clip_dur - 0.35, t1 - clip_start)
        if rel1 - rel0 < 0.7:
            continue
        cues.append({
            "id": f"c{idx:02d}",
            "t0": round(rel0, 3),
            "t1": round(rel1, 3),
            "line1": txt_lines[0],
            "line2": " ".join(txt_lines[1:]) if len(txt_lines) > 1 else "",
        })
        idx += 1

    # 4-case inter-caption gap/transition resolver (zero collisions, zero 1-frame blinks, zero stale text!):
    for i in range(len(cues) - 1):
        cur, nxt = cues[i], cues[i + 1]
        gap = nxt["t0"] - cur["t1"]
        if gap < 0.0:
            # Case A: Overlap -> cleanly hand off 40ms before next cue (never double-stack!)
            cur["t1"] = round(max(cur["t0"] + 0.65, nxt["t0"] - 0.04), 3)
            cur["relay"] = "cut-hand-off"
        elif gap <= 0.45:
            # Case B: Tight back-to-back -> seamless blur-cross-morph relay (zero ugly empty blink!)
            cur["t1"] = round(min(nxt["t0"] + 0.06, cur["t1"] + 0.14), 3)
            cur["relay"] = "seamless-morph"
        elif gap <= 2.2:
            # Case C: Short musical breath -> linger gently (+0.18s) then dissolve softly into next beat
            cur["t1"] = round(min(nxt["t0"] - 0.28, cur["t1"] + 0.18), 3)
            cur["relay"] = "breath-fade"
        else:
            # Case D: Long instrumental break (>2.2s) -> exit cleanly so artwork breathes undisturbed!
            cur["relay"] = "clean-exit"
    if cues:
        cues[-1]["relay"] = "final-exit"
    return cues


def main() -> int:
    ap = argparse.ArgumentParser(description="Overlay silky animated Devanagari lyric captions onto a Short MP4.")
    ap.add_argument("--input", required=True)
    ap.add_argument("--srt", required=True)
    ap.add_argument("--clip-start", type=float, default=32.0, help="Audio start time of the Short relative to SRT")
    ap.add_argument("--min-offset", type=float, default=2.6, help="Delay first caption so opener title clears first")
    ap.add_argument("--bottom", type=int, default=560, help="Bottom safe-zone padding (px) — clears BOTH YT Shorts & IG Reels bottom UI")
    ap.add_argument("--size", type=int, default=48, help="Devanagari caption font size (px)")
    ap.add_argument("--mode", choices=["lyric", "phrase", "word"], default="lyric", help="lyric=FROZEN pill, phrase=no-bg balanced long line, word=no-bg hero chant")
    ap.add_argument("--vibe", choices=["auto", "ecstatic", "serene", "tandav"], default="auto", help="Matches caption glide axis, blur softness, and speed to transition vibe")
    ap.add_argument("--bpm", type=float, default=0.0, help="Track BPM (auto-reads sibling .beats.json if 0)")
    ap.add_argument("--blur-morph", action="store_true", default=True, help="3-tier optical defocus + subtle distortion morph on enter/exit (default: on)")
    ap.add_argument("--hw", action="store_true")
    ap.add_argument("--output", required=True)
    args = ap.parse_args()

    src = Path(args.input).expanduser().resolve()
    srt = Path(args.srt).expanduser().resolve()
    out = Path(args.output).expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)

    bpm = args.bpm
    if bpm <= 0:
        beats_json = src.with_suffix(".beats.json")
        if beats_json.exists():
            bpm = float(json.loads(beats_json.read_text(encoding="utf-8")).get("detectedBPM", 92.0))
        else:
            bpm = 92.0
    vibe = args.vibe
    if vibe == "auto":
        nm = src.name.lower()
        if any(k in nm for k in ("shiv", "tandav", "mahadev", "damaru")):
            vibe = "tandav"
        elif any(k in nm for k in ("stotra", "stuti", "bhishma", "kunti", "samdarshi", "yaman", "bhairav")):
            vibe = "serene"
        else:
            vibe = "ecstatic"

    # Snappy, responsive music-coupled profiles (zero sluggish blur lag! Crisp text locks fast!)
    VIBE_PROFILES = {
        "ecstatic": {"x_amp": 28, "y_in": 14, "y_out": -12, "sig_m": 6, "sig_h": 12, "in_mult": 0.30, "out_mult": 0.24, "k_base": 8.6},
        "serene":   {"x_amp": 0,  "y_in": 24, "y_out": -18, "sig_m": 7, "sig_h": 14, "in_mult": 0.40, "out_mult": 0.34, "k_base": 6.4},
        "tandav":   {"x_amp": 42, "y_in": 8,  "y_out": -8,  "sig_m": 5, "sig_h": 10, "in_mult": 0.20, "out_mult": 0.17, "k_base": 11.2},
    }
    vp = VIBE_PROFILES[vibe]

    beat_period = 60.0 / max(55.0, min(160.0, bpm))
    target_in = max(0.14, min(0.32, beat_period * vp["in_mult"]))
    target_out = max(0.12, min(0.28, beat_period * vp["out_mult"]))
    glide_k = max(7.5, min(15.0, vp["k_base"] / max(0.55, beat_period)))
    print(f"[animated-captions] Vibe={vibe} | BPM={bpm:.1f} -> in={target_in:.2f}s, out={target_out:.2f}s, glide_k={glide_k:.2f}, x_amp={vp['x_amp']}px, blur={vp['sig_m']}/{vp['sig_h']}")

    dur = probe_dur(src)
    cues = parse_srt_window(srt, args.clip_start, dur, min_start_offset=args.min_offset)
    if not cues:
        print("WARN: No SRT cues fell inside this clip window; copying unchanged.")
        return 1

    print(f"[animated-captions] Found {len(cues)} synced cues in [{args.clip_start:.1f}s..{args.clip_start+dur:.1f}s]:")
    for c in cues:
        mid_t = (c["t0"] + c["t1"]) * 0.5
        out_rgb, glow_rgb = sample_relative_outline(src, mid_t, args.bottom)
        c["outlineRgb"] = out_rgb
        c["glowRgb"] = glow_rgb
        print(f"  {c['id']}: {c['t0']:.2f}s..{c['t1']:.2f}s [{c.get('relay','?')}] | outline=rgb({out_rgb}) | {c['line1']} / {c['line2']}")

    with tempfile.TemporaryDirectory(prefix="vaani_caps_") as tmp:
        tp = Path(tmp)
        cues_json = tp / "cues.json"
        cues_json.write_text(json.dumps(cues, ensure_ascii=False, indent=2), encoding="utf-8")
        cards_dir = tp / "cards"
        subprocess.run([
            "node", str(HERE / "render-lyric-cards.mjs"),
            "--json", str(cues_json),
            "--out-dir", str(cards_dir),
            "--mode", args.mode,
            "--bottom", str(args.bottom),
            "--size", str(args.size),
        ], check=True)

        inputs = ["-i", str(src)]
        chains = []
        prev = "[0:v]"
        # 3-tier optical focus-pull & subtle anamorphic distortion morph (zero bounce, fast cross-platform!)
        # Layer C (haze aura + slight horizontal stretch) -> Layer B (medium directional defocus) -> Layer A (razor crisp)
        for i, c in enumerate(cues, 1):
            t0, t1 = c["t0"], c["t1"]
            span = t1 - t0
            in_d = min(target_in, span * 0.28)
            out_d = min(target_out, span * 0.26)
            fo_st = max(t0 + in_d, t1 - out_d)
            png_path = cards_dir / f"{c['id']}.png"

            # Crop the active caption band dynamically so lifted safe-zone (--bottom >= 520) is NEVER cropped out!
            band_h = min(1920, max(720 if args.mode == "word" else 520, args.bottom + 360))
            band_y = 1920 - band_h
            png_crisp = cards_dir / f"{c['id']}_crisp.png"
            png_med = cards_dir / f"{c['id']}_med.png"
            png_haze = cards_dir / f"{c['id']}_haze.png"
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(png_path),
                "-vf", f"crop=1080:{band_h}:0:{band_y},format=rgba",
                str(png_crisp),
            ], check=True)
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(png_crisp),
                "-vf", f"format=rgba,gblur=sigma={vp['sig_m']}",
                str(png_med),
            ], check=True)
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(png_crisp),
                "-vf", f"format=rgba,gblur=sigma={vp['sig_h']}",
                str(png_haze),
            ], check=True)

            input_idx = sum(1 for tok in inputs if tok == "-i")
            inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(png_haze)]
            inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(png_med)]
            inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(png_crisp)]
            i_haze, i_med, i_crisp = input_idx, input_idx + 1, input_idx + 2

            # Coupled multi-axis motion matching transition direction (alternates L/R for ecstatic & tandav; pure vertical for serene!)
            dir_sign = (-1 if (i % 2 == 1) else 1) if vp["x_amp"] > 0 else 0
            x_expr = (
                f"if(lt(t\\,{fo_st:.3f})\\,"
                f"{dir_sign * vp['x_amp']}*exp(-{glide_k:.2f}*max(0\\,t-{t0:.3f}))\\,"
                f"{-dir_sign * int(vp['x_amp']*0.7)}*pow(min(1\\,max(0\\,(t-{fo_st:.3f})/{out_d:.3f}))\\,2))"
            )
            y_expr = (
                f"{band_y}+if(lt(t\\,{fo_st:.3f})\\,"
                f"{vp['y_in']}*exp(-{glide_k:.2f}*max(0\\,t-{t0:.3f}))\\,"
                f"{vp['y_out']}*pow(min(1\\,max(0\\,(t-{fo_st:.3f})/{out_d:.3f}))\\,2))"
            )

            # Snappy isotropic cross-morph (crisp layer locks in rapidly — zero foggy lag!)
            t_m_in = t0 + in_d * 0.16
            t_c_in = t0 + in_d * 0.34
            t_c_fo = fo_st
            t_m_fo = fo_st + out_d * 0.18
            t_h_fo = fo_st + out_d * 0.36

            en = f"enable='between(t\\,{t0:.3f}\\,{t1 + 0.06:.3f})'"
            chains.append(f"[{i_haze}:v]split=2[hsrcA{i}][hsrcB{i}]")
            chains.append(f"[{i_med}:v]split=2[msrcA{i}][msrcB{i}]")
            chains.append(
                f"[hsrcA{i}]format=rgba,"
                f"fade=t=in:st={t0:.3f}:d={in_d*0.36:.3f}:alpha=1,"
                f"fade=t=out:st={t0 + in_d*0.40:.3f}:d={in_d*0.36:.3f}:alpha=1[hi{i}]"
            )
            chains.append(
                f"[hsrcB{i}]format=rgba,"
                f"fade=t=in:st={t_h_fo:.3f}:d={out_d*0.26:.3f}:alpha=1,"
                f"fade=t=out:st={t1 - out_d*0.32:.3f}:d={out_d*0.32:.3f}:alpha=1[ho{i}]"
            )
            chains.append(
                f"[msrcA{i}]format=rgba,"
                f"fade=t=in:st={t_m_in:.3f}:d={in_d*0.30:.3f}:alpha=1,"
                f"fade=t=out:st={t0 + in_d*0.58:.3f}:d={in_d*0.34:.3f}:alpha=1[mi{i}]"
            )
            chains.append(
                f"[msrcB{i}]format=rgba,"
                f"fade=t=in:st={t_m_fo:.3f}:d={out_d*0.26:.3f}:alpha=1,"
                f"fade=t=out:st={t1 - out_d*0.26:.3f}:d={out_d*0.26:.3f}:alpha=1[mo{i}]"
            )
            chains.append(
                f"[{i_crisp}:v]format=rgba,"
                f"fade=t=in:st={t_c_in:.3f}:d={in_d*0.52:.3f}:alpha=1,"
                f"fade=t=out:st={t_c_fo:.3f}:d={out_d*0.54:.3f}:alpha=1[cr{i}]"
            )

            # Composite smoothly: Haze -> Medium Isotropic -> Crisp Focus Pull (coupled X+Y vibe motion!)
            chains.append(f"{prev}[hi{i}]overlay=x='{x_expr}':y='{y_expr}':{en}[a{i}]")
            chains.append(f"[a{i}][mi{i}]overlay=x='{x_expr}':y='{y_expr}':{en}[b{i}]")
            chains.append(f"[b{i}][cr{i}]overlay=x='{x_expr}':y='{y_expr}':{en}[c{i}]")
            chains.append(f"[c{i}][mo{i}]overlay=x='{x_expr}':y='{y_expr}':{en}[d{i}]")
            chains.append(f"[d{i}][ho{i}]overlay=x='{x_expr}':y='{y_expr}':{en}[v{i}]")
            prev = f"[v{i}]"

        chains.append(f"{prev}format=yuv420p[vout]")
        fc = ";".join(chains)
        cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", *inputs, "-filter_complex", fc, "-map", "[vout]", "-map", "0:a:0?", "-t", f"{dur:.3f}"]
        if args.hw and sys.platform == "darwin":
            cmd += ["-c:v", "h264_videotoolbox", "-b:v", "6M", "-maxrate", "8M", "-bufsize", "12M"]
        else:
            cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "19"]
        cmd += ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "copy", "-movflags", "+faststart", str(out)]
        subprocess.run(cmd, check=True)

    print(f"[animated-captions] OK -> {out} ({out.stat().st_size/(1024*1024):.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
