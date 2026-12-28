#!/usr/bin/env python3
"""Create a crisp 9:16 (1080x1920) YouTube Short from any 16:9 katha/kirtan/bhajan MP4.

Features:
- Full-bleed softly blurred matching background + sharp centered 16:9 frame (no head cropping).
- Optional SRT subtitle burn-in shifted cleanly to the clipped start time.
- Clean audio fade-in/out + optional EBU R128 loudness normalization.
- Writes companion <output>.json metadata for upload_short.py.
- Safe on low-RAM machines/VMs (configurable preset).

Usage:
  python3 scripts/youtube-shorts/make_short.py \
    --input scratch/production-videos/03-radha-kripa-kataksh.mp4 \
    --srt scratch/production-videos/03-radha-kripa-kataksh.srt \
    --start 12 --duration 45 \
    --title "श्री राधा कृपा कटाक्ष | #Shorts #RadhaKrishna" \
    --output scratch/shorts/03-radha-kripa-kataksh-short.mp4
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def parse_srt_time(ts: str) -> float:
    h, m, s_ms = ts.strip().split(":")
    s, ms = s_ms.replace(".", ",").split(",")
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def format_srt_time(seconds: float) -> str:
    seconds = max(0.0, seconds)
    ms = int(round((seconds - int(seconds)) * 1000))
    total_s = int(seconds)
    if ms == 1000:
        ms = 0
        total_s += 1
    h, rem = divmod(total_s, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def shift_srt_clip(src_srt: Path, dst_srt: Path, start_s: float, duration_s: float) -> int:
    """Slice and re-zero an SRT file to [start_s, start_s + duration_s]."""
    raw = src_srt.read_text(encoding="utf-8", errors="ignore")
    blocks = re.split(r"\r?\n\r?\n", raw.strip())
    end_s = start_s + duration_s
    out_blocks: list[str] = []
    idx = 1

    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if len(lines) < 2:
            continue
        time_idx = 1 if "-->" in lines[1] else (0 if "-->" in lines[0] else -1)
        if time_idx < 0:
            continue
        t_parts = lines[time_idx].split("-->")
        if len(t_parts) != 2:
            continue
        t0, t1 = parse_srt_time(t_parts[0]), parse_srt_time(t_parts[1])
        if t1 <= start_s or t0 >= end_s:
            continue
        text = "\n".join(lines[time_idx + 1 :]).strip()
        if not text:
            continue
        nt0 = max(0.0, t0 - start_s)
        nt1 = min(duration_s, t1 - start_s)
        if nt1 - nt0 < 0.2:
            continue
        out_blocks.append(f"{idx}\n{format_srt_time(nt0)} --> {format_srt_time(nt1)}\n{text}")
        idx += 1

    dst_srt.write_text("\n\n".join(out_blocks) + ("\n" if out_blocks else ""), encoding="utf-8")
    return len(out_blocks)


def escape_filter_path(path: Path) -> str:
    s = str(path.resolve())
    return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def probe_duration(video_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        text=True,
    ).strip()
    return float(out)


def has_subtitles_filter() -> bool:
    try:
        out = subprocess.check_output(
            ["ffmpeg", "-hide_banner", "-filters"],
            text=True,
            stderr=subprocess.DEVNULL,
        )
        return " subtitles " in out
    except Exception:
        return False


def main() -> int:
    ap = argparse.ArgumentParser(description="Create a 9:16 YouTube Short from a 16:9 MP4.")
    ap.add_argument("--input", required=True, help="Source MP4 path")
    ap.add_argument("--output", required=True, help="Output 9:16 MP4 path")
    ap.add_argument("--srt", help="Optional source SRT path for burned-in captions")
    ap.add_argument("--start", type=float, default=12.0, help="Clip start time in seconds (default: 12)")
    ap.add_argument("--duration", type=float, default=45.0, help="Clip duration in seconds, up to 175 for 3-min Shorts (default: 45)")
    ap.add_argument("--theme", choices=["maroon", "emerald", "navy", "obsidian", "cinematic", "story-bw", "gold-heritage"], default="maroon", help="Cloned visual theme (see presets.json)")
    ap.add_argument("--eq", choices=["katha-warm", "katha-warm-lowmid", "katha-voice-crisp", "kirtan-steady", "cinematic-bass", "none"], default="katha-warm", help="Audio mastering EQ profile (strict -1.0 dBTP ceiling)")
    ap.add_argument("--hook-top", default="", help="Gold Line-1 hook text for top banner")
    ap.add_argument("--hook-sub", default="", help="White Lines 2-3 hook text for top banner")
    ap.add_argument("--badge", default="दिव्य वाणी · वृन्दोपनिषद्", help="Small pill badge above hook")
    ap.add_argument("--no-overlay", action="store_true", help="Skip HTML brand/hook overlay PNG")
    ap.add_argument("--title", default="", help="YouTube Short title (auto-derived if omitted)")
    ap.add_argument("--description", default="", help="YouTube Short description")
    ap.add_argument("--tags", default="RadhaKrishna,Bhajan,Vrindavan,Shorts,VrindopnishadVaani,Devotional", help="Comma-separated tags")
    ap.add_argument("--privacy", choices=["private", "unlisted", "public"], default="private", help="Default privacy status (default: private)")
    ap.add_argument("--publish-at", default="", help="Optional ISO-8601 UTC publish time (requires --privacy private)")
    ap.add_argument("--preset", default="veryfast", help="x264 preset (default: veryfast)")
    ap.add_argument("--crf", type=int, default=22, help="x264 CRF quality (default: 22)")
    ap.add_argument("--no-subtitles", action="store_true", help="Skip burning SRT captions")
    ap.add_argument("--no-loudnorm", action="store_true", help="Skip audio loudnorm pass")
    ap.add_argument("--hw", action="store_true", help="Use Apple VideoToolbox hardware encoder on macOS")
    args = ap.parse_args()

    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        print("ERROR: ffmpeg and ffprobe must be installed.", file=sys.stderr)
        return 1

    src = Path(args.input).expanduser().resolve()
    out = Path(args.output).expanduser().resolve()
    if not src.exists():
        print(f"ERROR: input not found: {src}", file=sys.stderr)
        return 1

    duration = min(175.0, max(5.0, args.duration))
    total_dur = probe_duration(src)
    start = max(0.0, min(args.start, max(0.0, total_dur - duration)))
    if total_dur < duration:
        start = 0.0
        duration = max(5.0, min(175.0, total_dur))

    stem_title = re.sub(r"^\d+[-_]", "", src.stem).replace("-", " ").replace("_", " ").strip().title()
    hook_top = args.hook_top.strip() or stem_title
    hook_sub = args.hook_sub.strip() or "वृन्दोपनिषद् वाणी की ओर से\nदिव्य भजन व संकीर्तन"

    out.parent.mkdir(parents=True, exist_ok=True)
    fade_out_start = max(0.0, duration - 0.8)

    with tempfile.TemporaryDirectory(prefix="vaani_short_") as tmp:
        overlay_png = None
        overlay_script = Path(__file__).resolve().parent / "render-overlay.mjs"
        if not args.no_overlay and overlay_script.exists() and shutil.which("node"):
            ov_path = Path(tmp) / "overlay.png"
            ov_cmd = [
                "node",
                str(overlay_script),
                "--out",
                str(ov_path),
                "--theme",
                args.theme,
                "--hook-top",
                hook_top,
                "--hook-sub",
                hook_sub,
                "--badge",
                args.badge,
            ]
            res = subprocess.run(ov_cmd, check=False)
            if res.returncode == 0 and ov_path.exists():
                overlay_png = ov_path

        srt_filter = ""
        if args.srt and not args.no_subtitles:
            src_srt = Path(args.srt).expanduser().resolve()
            if src_srt.exists():
                clipped_srt = Path(tmp) / "clip.srt"
                cue_count = shift_srt_clip(src_srt, clipped_srt, start, duration)
                if cue_count > 0:
                    sidecar_srt = out.with_suffix(".srt")
                    shutil.copyfile(clipped_srt, sidecar_srt)
                    if has_subtitles_filter():
                        esc = escape_filter_path(clipped_srt)
                        srt_filter = (
                            f",subtitles={esc}:force_style="
                            "'FontName=Laila,FontSize=13,PrimaryColour=&H00FFFFFF,"
                            "OutlineColour=&H0014100C,BorderStyle=1,Outline=2,Shadow=1,"
                            "Alignment=2,MarginV=120'"
                        )
                    else:
                        print(f"[make_short] Note: ffmpeg lacks libass subtitles filter; saved sidecar SRT -> {sidecar_srt.name}")

        # Crisp 1080x1920 vertical canvas: downscale-blur-upscale backdrop + centered crisp frame + optional HTML overlay.
        ov_chain = f"[base][1:v]overlay=0:0" if overlay_png else "[base]null"
        vf = (
            "[0:v]split=2[bg][fg];"
            "[bg]scale=270:480:force_original_aspect_ratio=increase,"
            "crop=270:480,boxblur=8:2,scale=1080:1920:flags=bilinear,eq=brightness=-0.12:saturation=1.08[bgb];"
            "[fg]scale=1080:-2:force_original_aspect_ratio=decrease,eq=contrast=1.04:saturation=1.06[fgs];"
            "[bgb][fgs]overlay=(W-w)/2:(H-h)/2[base];"
            f"{ov_chain}"
            f"{srt_filter},"
            f"fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_start:.2f}:d=0.80,"
            "format=yuv420p[vout]"
        )

        presets_path = Path(__file__).resolve().parent / "presets.json"
        eq_map = json.loads(presets_path.read_text(encoding="utf-8")).get("eqProfiles", {}) if presets_path.exists() else {}
        af_parts = []
        if not args.no_loudnorm and args.eq != "none":
            af_parts.append(eq_map.get(args.eq, "highpass=f=85,loudnorm=I=-14:TP=-1.0:LRA=5"))
        af_parts.append(f"afade=t=in:st=0:d=0.35,afade=t=out:st={fade_out_start:.2f}:d=0.80")
        af = ",".join(af_parts)

        cmd = [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "warning",
            "-ss",
            f"{start:.2f}",
            "-t",
            f"{duration:.2f}",
            "-i",
            str(src),
        ]
        if overlay_png:
            cmd += ["-i", str(overlay_png)]
        cmd += [
            "-filter_complex",
            vf,
            "-map",
            "[vout]",
            "-map",
            "0:a:0?",
            "-af",
            af,
        ]
        if args.hw and sys.platform == "darwin":
            cmd += ["-c:v", "h264_videotoolbox", "-b:v", "5M", "-maxrate", "6M", "-bufsize", "10M"]
        else:
            cmd += ["-c:v", "libx264", "-preset", args.preset, "-crf", str(args.crf)]

        cmd += [
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-r",
            "30",
            "-movflags",
            "+faststart",
            str(out),
        ]

        print(f"[make_short] Rendering {out.name} ({start:.1f}s..{start+duration:.1f}s)")
        subprocess.run(cmd, check=True)

    stem_title = re.sub(r"^\d+[-_]", "", src.stem).replace("-", " ").replace("_", " ").strip().title()
    title = (args.title.strip() or f"{stem_title} | Vrindopnishad Vaani #Shorts")[:100]
    if "#shorts" not in title.lower():
        title = (title[:91] + " #Shorts").strip()

    description = args.description.strip() or (
        f"{stem_title}\n\n"
        "वृन्दोपनिषद् वाणी की ओर से दिव्य भजन, पद व संकीर्तन।\n"
        "॥ जय श्री राधावल्लभ लाल की जय ॥\n\n"
        "#Shorts #RadhaKrishna #Vrindavan #Bhajan #VrindopnishadVaani #Devotional"
    )

    meta = {
        "video": str(out),
        "title": title,
        "description": description,
        "tags": [t.strip() for t in args.tags.split(",") if t.strip()],
        "categoryId": "10",
        "privacyStatus": "private" if args.publish_at else args.privacy,
        "publishAt": args.publish_at or None,
        "madeForKids": False,
        "containsSyntheticMedia": True,
        "source": str(src),
        "clipStart": start,
        "clipDuration": duration,
    }
    meta_path = out.with_suffix(".json")
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[make_short] OK -> {out} ({out.stat().st_size / (1024*1024):.1f} MB)")
    print(f"[make_short] META -> {meta_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
