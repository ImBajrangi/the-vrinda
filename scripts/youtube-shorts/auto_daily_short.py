#!/usr/bin/env python3
"""Automated daily Shorts queue runner (zero duplicates, resumable state).

Picks the next unposted MP4 from --source-dir, cuts a 45s 9:16 Short with make_short.py,
uploads it directly to Vaani via upload_short.py, and records it in state.json.

Works on both macOS and Oracle Cloud Ubuntu VM (cron / systemd timer).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main() -> int:
    ap = argparse.ArgumentParser(description="Auto-cut and upload the next daily YouTube Short.")
    ap.add_argument("--source-dir", required=True, help="Directory of owned 16:9 MP4s")
    ap.add_argument("--out-dir", required=True, help="Output directory for rendered Shorts")
    ap.add_argument("--state", required=True, help="State JSON file tracking uploaded sources")
    ap.add_argument("--start", type=float, default=12.0, help="Clip start time in seconds")
    ap.add_argument("--duration", type=float, default=45.0, help="Clip duration in seconds")
    ap.add_argument("--privacy", choices=["private", "unlisted", "public"], default="private")
    ap.add_argument("--schedule-hours-ahead", type=float, default=0.0, help="If >0, schedule publishAt N hours from now")
    ap.add_argument("--hw", action="store_true", help="Use macOS VideoToolbox hardware encoding")
    ap.add_argument("--dry-run", action="store_true", help="Cut Short and dry-run upload metadata only")
    args = ap.parse_args()

    src_dir = Path(args.source_dir).expanduser().resolve()
    out_dir = Path(args.out_dir).expanduser().resolve()
    state_path = Path(args.state).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    state_path.parent.mkdir(parents=True, exist_ok=True)

    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {"uploaded": []}
    done = set(state.get("uploaded", []))

    candidates = sorted(p for p in src_dir.glob("*.mp4") if p.name not in done)
    if not candidates:
        print("[auto_daily_short] Queue empty — all source MP4s have been posted.")
        return 0

    src = candidates[0]
    srt = src.with_suffix(".srt")
    short_mp4 = out_dir / f"{src.stem}-short.mp4"
    short_meta = short_mp4.with_suffix(".json")

    publish_at = ""
    if args.schedule_hours_ahead > 0:
        dt = datetime.now(timezone.utc) + timedelta(hours=args.schedule_hours_ahead)
        publish_at = dt.strftime("%Y-%m-%dT%H:%M:%SZ")

    make_cmd = [
        sys.executable,
        str(HERE / "make_short.py"),
        "--input",
        str(src),
        "--output",
        str(short_mp4),
        "--start",
        str(args.start),
        "--duration",
        str(args.duration),
        "--privacy",
        args.privacy,
    ]
    if srt.exists():
        make_cmd += ["--srt", str(srt)]
    if publish_at:
        make_cmd += ["--publish-at", publish_at]
    if args.hw:
        make_cmd += ["--hw"]

    subprocess.run(make_cmd, check=True)

    up_cmd = [sys.executable, str(HERE / "upload_short.py"), "--meta", str(short_meta)]
    if args.dry_run:
        up_cmd += ["--dry-run"]
    subprocess.run(up_cmd, check=True)

    if not args.dry_run:
        state["uploaded"].append(src.name)
        state["lastRunUtc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        state_path.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
        print(f"[auto_daily_short] Recorded {src.name} in {state_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
