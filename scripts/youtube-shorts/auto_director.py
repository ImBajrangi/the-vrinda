#!/usr/bin/env python3
"""Smart Music-to-Style Auto-Director for Vrindopnisad Vaani Shorts.

Scans every owned MP3 in public/audio/ (excluding /chimes), cross-references Hindi titles
from src/data/publishedMusicAlbums.ts, measures real acoustic DNA (BPM, beat strength,
dynamic peak-energy hook window), and outputs scripts/youtube-shorts/shorts-catalog.json
mapping every single track to:
  - Optimal 22-32s hook start timestamp (automatically skips slow intros!)
  - Matching deity-pure visual bucket (radha_krishna | bal_krishna | shiva | temple_vrindavan)
  - Best production preset (gold-heritage | story-bw | cinematic)
  - Best EQ mastering curve (kirtan-steady | katha-warm | cinematic-bass)
  - Clean Hindi Devanagari hookTop / hookSub / YouTube #Shorts metadata

Usage:
  python3 scripts/youtube-shorts/auto_director.py
  python3 scripts/youtube-shorts/auto_director.py --limit 10   # fast smoke test
"""
from __future__ import annotations

import argparse
import array
import json
import math
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AUDIO_ROOT = ROOT / "public" / "audio"
ALBUMS_TS = ROOT / "src" / "data" / "publishedMusicAlbums.ts"
OUT_JSON = Path(__file__).resolve().parent / "shorts-catalog.json"


def parse_album_metadata() -> dict[str, dict]:
    """Extract mp3 filename -> {title, hindiTitle, artist} directly from publishedMusicAlbums.ts."""
    if not ALBUMS_TS.exists():
        return {}
    txt = ALBUMS_TS.read_text(encoding="utf-8", errors="ignore")
    mapping: dict[str, dict] = {}
    blocks = re.split(r"\n  \{\s*\n", txt)
    for blk in blocks:
        m_url = re.search(r"mp3:\s*['\"]([^'\"]+\.mp3)['\"]", blk)
        if not m_url:
            continue
        fname = Path(m_url.group(1)).name
        m_title = re.search(r"\btitle:\s*['\"]([^'\"]+)['\"]", blk)
        m_hi = re.search(r"\btitleDevanagari:\s*['\"]([^'\"]+)['\"]", blk)
        m_art = re.search(r"\bartist:\s*['\"]([^'\"]+)['\"]", blk)
        raw_hi = m_hi.group(1).strip() if m_hi else ""
        # Clean decorative suffix like "(महासंकीर्तन) • ११६ BPM" for crisp poster/Short display
        clean_hi = re.split(r"\s*[•·|—(]\s*", raw_hi)[0].strip() if raw_hi else ""
        clean_art = re.split(r"\s*\(", m_art.group(1).strip())[0].strip() if m_art else ""
        mapping[fname] = {
            "title": m_title.group(1).strip() if m_title else Path(fname).stem,
            "hindiTitle": clean_hi,
            "artist": clean_art,
        }
    return mapping


def classify_bucket(rel_path: str, title: str) -> tuple[str, str]:
    """Return (deity_bucket, mood_label) strictly preventing cross-deity leakage."""
    hay = f"{rel_path} {title}".lower()
    if any(k in hay for k in ("shiv", "tandav", "mahadev", "shambhu", "damaru", "bhole", "kailash")):
        return "shiva", "दिव्य शिव स्तोत्र"
    if any(k in hay for k in ("maiya", "makhan", "jashoda", "yashoda", "nand-bhawan", "nandkumar", "bal", "vatsalya", "kanhaiya", "gokul", "kamri", "jago-bansiwale")):
        return "bal_krishna", "बाल लीला · वात्सल्य रस"
    if any(k in hay for k in ("yamuna", "vrindavan-ke-rookh", "aarti", "gita", "bhishma", "kunti", "samdarshi", "chaurasi-kos", "brajmandal")):
        return "temple_vrindavan", "ब्रज धाम · दिव्य दर्शन"
    return "radha_krishna", "श्री राधा कृष्ण · दिव्य संकीर्तन"


def analyze_track_fast(mp3: Path, clip_len: float = 24.0) -> dict:
    """Fast 8 kHz mono scan: exact duration, BPM, beat strength, and peak-energy hook window."""
    dur_s = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp3)],
            text=True,
        ).strip()
    )
    # Scan up to first 180s at 8kHz mono (super fast, ~0.12s per track!)
    scan_dur = min(dur_s, 180.0)
    raw = subprocess.check_output(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error",
            "-t", f"{scan_dur:.1f}", "-i", str(mp3),
            "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "pipe:1",
        ]
    )
    buf = array.array("h")
    buf.frombytes(raw)
    if len(buf) < 8000:
        return {"duration": round(dur_s, 2), "hookStart": 0.0, "bpm": 90.0, "beatStrength": 0.05, "avgEnergy": 0.05}

    win = 4000  # 0.5s windows for hook detection
    energies = []
    for i in range(0, len(buf) - win, win):
        c = buf[i : i + win]
        energies.append(math.sqrt(sum(x * x for x in c) / win) / 32768.0)

    # Best hook start = highest rolling mean energy window AFTER skipping intro (first 8% or 6s) and avoiding outro (last 12%)
    clip_w = max(4, int(clip_len / 0.5))
    lo_idx = min(len(energies) - 1, max(12, int(len(energies) * 0.10)))
    hi_idx = max(lo_idx + 1, min(len(energies) - clip_w, int(len(energies) * 0.88)))
    best_i, best_e = lo_idx, -1.0
    for i in range(lo_idx, hi_idx):
        m = sum(energies[i : i + clip_w]) / clip_w
        if m > best_e:
            best_e, best_i = m, i
    hook_start = max(0.0, min(max(0.0, dur_s - clip_len), best_i * 0.5))

    # Fast 25 Hz onset autocorrelation around hook window for BPM & beat strength
    s0 = int(hook_start * 8000)
    s1 = min(len(buf), int((hook_start + min(30.0, clip_len)) * 8000))
    seg = buf[s0:s1]
    hop = 320  # 40ms -> 25 Hz
    env = []
    for i in range(0, max(0, len(seg) - hop), hop):
        c = seg[i : i + hop]
        env.append(math.sqrt(sum(x * x for x in c) / hop) / 32768.0)
    flux = [max(0.0, env[i] - env[i - 1]) for i in range(1, len(env))]
    bpm, strength = 90.0, 0.05
    if len(flux) > 40:
        mf = sum(flux) / len(flux)
        cf = [x - mf for x in flux]
        denom = sum(x * x for x in cf) + 1e-9
        best_lag, best_sc = 15, -1e9
        # 65..150 BPM -> lag 10..23 at 25 Hz
        for lag in range(10, 24):
            sc = sum(cf[i] * cf[i - lag] for i in range(lag, len(cf))) / denom
            if sc > best_sc:
                best_sc, best_lag = sc, lag
        bpm = round(60.0 * 25.0 / best_lag, 1)
        strength = round(max(0.0, best_sc), 3)

    return {
        "duration": round(dur_s, 2),
        "hookStart": round(hook_start, 2),
        "bpm": bpm,
        "beatStrength": strength,
        "avgEnergy": round(max(0.0, best_e), 3),
    }


def pick_style(rel_path: str, title: str, bpm: float, beat_strength: float) -> tuple[str, str]:
    hay = f"{rel_path} {title}".lower()
    if any(k in hay for k in ("kirtan", "mahakirtan", "dhamal", "hori", "sankirtan", "tandav", "raas", "qawwali", "teentaal")) or beat_strength >= 0.14 or bpm >= 112:
        return "gold-heritage", "kirtan-steady"
    if any(k in hay for k in ("stotra", "stuti", "ashtak", "kataksh", "gita", "bhishma", "kunti", "samdarshi", "chaurasi", "sandhya", "yaman", "bhairav")):
        return "story-bw", "katha-warm"
    if beat_strength >= 0.09:
        return "gold-heritage", "kirtan-steady"
    return "story-bw", "katha-warm"


def clean_slug_title(stem: str) -> str:
    s = re.sub(r"^w\d+[a-z]?-\d+[-_]", "", stem, flags=re.I)
    return s.replace("-", " ").replace("_", " ").strip().title()


def main() -> int:
    ap = argparse.ArgumentParser(description="Analyze entire public/audio library and build shorts-catalog.json")
    ap.add_argument("--limit", type=int, default=0, help="Optional cap for fast testing")
    ap.add_argument("--clip-len", type=float, default=24.0, help="Target Short hook duration in seconds")
    args = ap.parse_args()

    meta_map = parse_album_metadata()
    mp3s = sorted(
        p for p in AUDIO_ROOT.rglob("*.mp3")
        if "/chimes/" not in str(p) and "hit-chaurasi/SHCJ" not in str(p)
    )
    if args.limit > 0:
        mp3s = mp3s[: args.limit]

    print(f"[auto_director] Scanning {len(mp3s)} owned tracks (skipping /chimes & raw SHCJ stubs)...")
    entries = []
    style_counts: dict[str, int] = {}
    bucket_counts: dict[str, int] = {}

    for i, mp3 in enumerate(mp3s, 1):
        rel = str(mp3.relative_to(ROOT))
        m = meta_map.get(mp3.name, {})
        title = m.get("title") or clean_slug_title(mp3.stem)
        hi_title = m.get("hindiTitle") or ""
        try:
            dna = analyze_track_fast(mp3, clip_len=args.clip_len)
        except Exception as e:
            print(f"  WARN skipped {mp3.name}: {e}", file=sys.stderr)
            continue
        if dna["duration"] < 15.0:
            continue
        bucket, mood_label = classify_bucket(rel, title)
        style, eq_profile = pick_style(rel, title, dna["bpm"], dna["beatStrength"])
        style_counts[style] = style_counts.get(style, 0) + 1
        bucket_counts[bucket] = bucket_counts.get(bucket, 0) + 1

        hook_top = hi_title.split("|")[0].strip() if hi_title and re.search(r"[\u0900-\u097F]", hi_title) else title
        entries.append({
            "id": mp3.stem,
            "audio": rel,
            "title": title,
            "hookTop": hook_top[:42],
            "hookSub": mood_label,
            "bucket": bucket,
            "style": style,
            "eqProfile": eq_profile,
            "hookStart": dna["hookStart"],
            "clipDuration": min(args.clip_len, max(12.0, dna["duration"] - 2.0)),
            "bpm": dna["bpm"],
            "beatStrength": dna["beatStrength"],
            "duration": dna["duration"],
            "avgEnergy": dna["avgEnergy"],
            "tags": [
                "Shorts",
                "VrindopnishadVaani",
                "RadhaKrishna" if bucket != "shiva" else "HarHarMahadev",
                "Vrindavan",
                "Bhajan",
                "Devotional",
            ],
        })
        if i % 25 == 0 or i == len(mp3s):
            print(f"  scanned {i}/{len(mp3s)}...")

    out = {
        "version": "1.0.0",
        "totalTracks": len(entries),
        "styleDistribution": style_counts,
        "bucketDistribution": bucket_counts,
        "tracks": entries,
    }
    OUT_JSON.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[auto_director] OK -> {OUT_JSON} ({len(entries)} tracks)")
    print(f"  styles:  {style_counts}")
    print(f"  buckets: {bucket_counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
