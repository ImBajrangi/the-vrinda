#!/usr/bin/env python3
"""End-to-End Automated Shorts Producer (10/10 Locked Stack Enforced).

Flow per track from shorts-catalog.json:
  1. Lock gate: verifies scripts/youtube-shorts/locks.json (warns/aborts if unlocked unexpectedly).
  2. Visual render: make_montage_short.py (curated deity bucket + BPM beat-locked vibe xfade
     + zero-bounce continuous smoothstep zoom + BT.709 cinema grade + -14 LUFS / -1.0 dBTP).
  3. Caption pass (auto-runs ONLY when a verified matching .srt exists!):
     add_animated_captions.py (v2.2 snappy isotropic blur + v1.2 relative-color outlines +
     v1.0 4-case inter-caption relay state machine + vibe-coupled motion).
  4. Metadata: writes upload-ready <id>.json (#Shorts, Hindi title, poet credit, tags).
  5. State: records completed track IDs in shorts-state.json (resumable, zero duplicates).
  6. Optional upload (--upload): pushes directly to Vaani (UCSIwFMnCtIpZQC7u-gwOj5A) via
     official YouTube Data API v3 (upload_short.py, chmod 600 OAuth creds).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CATALOG = HERE / "shorts-catalog.json"
POOL = HERE / "curated_portrait_pool.json"
LOCKS = HERE / "locks.json"
SRT_DIR = ROOT / "scratch" / "production-videos"


def find_matching_srt(track_id: str) -> Path | None:
    if not SRT_DIR.exists():
        return None
    parts = [x for x in track_id.lower().split("-") if len(x) >= 4 and not x.startswith("w")]
    best, best_score = None, 0
    for f in SRT_DIR.glob("*.srt"):
        fn = f.name.lower()
        score = sum(1 for tok in parts if tok in fn)
        if score >= 2 and score > best_score:
            best, best_score = f, score
    return best


def verify_locks(allow_unlocked: bool = False) -> None:
    if not LOCKS.exists():
        print("WARN: locks.json missing; continuing.", file=sys.stderr)
        return
    data = json.loads(LOCKS.read_text(encoding="utf-8"))
    segs = data.get("segments", {})
    unlocked = [k for k, v in segs.items() if not v.get("locked")]
    print(f"[locks] {len(segs) - len(unlocked)}/{len(segs)} segments LOCKED (updated {data.get('updatedAt','?')})")
    if unlocked and not allow_unlocked:
        print(f"ERROR: Unlocked segments detected: {unlocked}. Pass --allow-unlocked to override.", file=sys.stderr)
        sys.exit(2)


def main() -> int:
    ap = argparse.ArgumentParser(description="End-to-end locked Vaani Shorts automation runner.")
    ap.add_argument("--catalog", default=str(CATALOG))
    ap.add_argument("--pool", default=str(POOL))
    ap.add_argument("--out-dir", default=str(ROOT / "scratch" / "shorts" / "auto"))
    ap.add_argument("--state", default=str(HERE / "shorts-state.json"))
    ap.add_argument("--only", default="", help="Comma-separated track IDs")
    ap.add_argument("--limit", type=int, default=5, help="Max tracks per run (0=all)")
    ap.add_argument("--caption-mode", choices=["lyric", "phrase", "word", "none"], default="phrase", help="Locked caption mode when verified SRT exists (default: phrase)")
    ap.add_argument("--hw", action="store_true", help="Use Apple VideoToolbox on macOS")
    ap.add_argument("--upload", action="store_true", help="Upload directly to Vaani via YouTube Data API v3")
    ap.add_argument("--privacy", choices=["private", "unlisted", "public"], default="private")
    ap.add_argument("--force", action="store_true", help="Re-render even if already in state/disk")
    ap.add_argument("--allow-unlocked", action="store_true", help="Bypass 10/10 locks.json gate")
    args = ap.parse_args()

    verify_locks(allow_unlocked=args.allow_unlocked)

    cat = json.loads(Path(args.catalog).read_text(encoding="utf-8"))
    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    state_p = Path(args.state).expanduser().resolve()
    state = json.loads(state_p.read_text(encoding="utf-8")) if state_p.exists() else {"rendered": [], "uploaded": []}

    only_set = {x.strip() for x in args.only.split(",") if x.strip()}
    tracks = cat["tracks"]
    if only_set:
        tracks = [t for t in tracks if t["id"] in only_set]
    elif not args.force:
        done = set(state.get("rendered", []))
        tracks = [t for t in tracks if t["id"] not in done]

    if args.limit > 0 and not only_set:
        tracks = tracks[: args.limit]

    if not tracks:
        print("[batch_produce_shorts] Queue complete — nothing new to render.")
        return 0

    for idx, t in enumerate(tracks, 1):
        tid = t["id"]
        audio_path = ROOT / t["audio"]
        base_mp4 = out_dir / f"{tid}.mp4"
        srt_path = find_matching_srt(tid)
        vibe = "tandav" if t["bucket"] == "shiva" else ("serene" if t["style"] == "story-bw" else "ecstatic")
        final_mp4 = out_dir / f"{tid}-final.mp4" if (args.caption_mode != "none" and srt_path) else base_mp4
        out_meta = out_dir / f"{tid}.json"

        print(f"\n[{idx}/{len(tracks)}] {tid} | {t['style']} | {t['bucket']} | vibe={vibe} | hook={t['hookStart']}s | srt={'YES' if srt_path else 'NO'}")

        if args.force or not base_mp4.exists():
            cmd = [
                sys.executable, str(HERE / "make_montage_short.py"),
                "--pool", str(args.pool),
                "--bucket", t["bucket"],
                "--audio", str(audio_path),
                "--start", str(t["hookStart"]),
                "--duration", str(t["clipDuration"]),
                "--style", t["style"],
                "--hook-top", t["hookTop"],
                "--hook-sub", t["hookSub"],
                "--seed", str(sum(ord(c) for c in tid) % 10000),
                "--output", str(base_mp4),
            ]
            if args.hw:
                cmd.append("--hw")
            subprocess.run(cmd, check=True)

        if args.caption_mode != "none" and srt_path and (args.force or not final_mp4.exists()):
            cmd_cap = [
                sys.executable, str(HERE / "add_animated_captions.py"),
                "--input", str(base_mp4),
                "--srt", str(srt_path),
                "--clip-start", str(t["hookStart"]),
                "--min-offset", "2.6",
                "--mode", args.caption_mode,
                "--vibe", vibe,
                "--output", str(final_mp4),
            ]
            if args.hw:
                cmd_cap.append("--hw")
            res = subprocess.run(cmd_cap, check=False)
            if res.returncode != 0:
                print(f"  WARN: No SRT cues fell inside [{t['hookStart']}s..]; keeping clean visual Short.")
                final_mp4 = base_mp4

        title = f"{t['hookTop']} | वृन्दोपनिषद् वाणी #Shorts"[:100]
        description = (
            f"{t['title']}\n"
            f"{t['hookSub']}\n\n"
            "वृन्दोपनिषद् वाणी की ओर से दिव्य भजन, पद, स्तोत्र एवं महासंकीर्तन।\n"
            "॥ जय श्री राधावल्लभ लाल की जय ॥\n\n"
            + " ".join(f"#{tag}" for tag in t.get("tags", ["Shorts", "VrindopnishadVaani"]))
        )
        meta = {
            "video": str(final_mp4),
            "title": title,
            "description": description,
            "tags": t.get("tags", ["Shorts", "VrindopnishadVaani"]),
            "categoryId": "10",
            "privacyStatus": args.privacy,
            "madeForKids": False,
            "containsSyntheticMedia": True,
            "style": t["style"],
            "bucket": t["bucket"],
            "vibe": vibe,
            "captionMode": args.caption_mode if final_mp4 != base_mp4 else "none",
            "bpm": t["bpm"],
            "hookStart": t["hookStart"],
            "sourceAudio": t["audio"],
        }
        out_meta.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        if tid not in state["rendered"]:
            state["rendered"].append(tid)
        state["lastRunUtc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        state_p.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")

        if args.upload and tid not in state.get("uploaded", []):
            subprocess.run([sys.executable, str(HERE / "upload_short.py"), "--meta", str(out_meta)], check=True)
            state.setdefault("uploaded", []).append(tid)
            state_p.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")

    print(f"\n[batch_produce_shorts] DONE ({len(tracks)} track(s)) -> {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
