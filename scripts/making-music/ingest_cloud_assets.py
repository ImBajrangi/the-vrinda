#!/usr/bin/env python3
"""
Making Music — Cloud Assets Ingestor (Native ffmpeg / ffprobe / cwebp — zero Pillow dep).

Strictly EXCLUDES:
  - VNT Saree Boutique files (Gemini_Generated_Image_*, *vnt*, *silk*, *saree*)
  - Food/delivery/cartoon/unrelated personal photos

Outputs into scratch/making-music/assets/ (keeps public/ clean & bundle size 0 delta):
  - hero-cutouts/*.webp      (transparent alpha WebP saint/deity hero cutouts)
  - backgrounds/*.webp       (1920x1080 compressed WebP hero backgrounds)
  - calligraphy/*.webp       (Devanagari calligraphy emblem sheets)
  - animations-index / sfx-index inside cloud-assets-manifest.json
"""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path("/Users/sakhi/code/vrindopnisad")
DOWNLOADS = Path("/Users/sakhi/Downloads")
DL1 = DOWNLOADS / "[1]"
NAAM_VIDS = DOWNLOADS / "naam_sab_kuch" / "videos"
SFX_DIR = DOWNLOADS / "Sound Library"

OUT = ROOT / "scratch" / "making-music" / "assets"
BG_DIR = OUT / "backgrounds"
CUTOUT_DIR = OUT / "hero-cutouts"
CALLI_DIR = OUT / "calligraphy"

for d in (BG_DIR, CUTOUT_DIR, CALLI_DIR):
    d.mkdir(parents=True, exist_ok=True)

ALLOW_HERO_CUTOUTS = [
    (DL1 / "5yJzLjeakttN2Pdj_9Myi_1ce355d52755483ea266ceaf18091067.png", "saint-ambrish-hero"),
    (DL1 / "7gL-iphjN0jrjzOG81ogF_ffbbd472d37a41a48461d703593dee6a.png", "saint-darshan-hero-hq"),
    (DL1 / "rdgm-bgRemove.png", "saint-rajendradas-hero"),
]

ALLOW_NAMED_BG_FILES = [
    (DOWNLOADS / "Moonlit Krishna by the Riverside Ghat-2.png", "bg-moonlit-krishna-ghat"),
    (DOWNLOADS / "Moonlit Krishna by the Sacred Lake-1.png", "bg-moonlit-krishna-lake"),
    (DOWNLOADS / "Radiant Lotus Goddess with Glowing Veil.png", "bg-radiant-lotus-goddess"),
    (DOWNLOADS / "Shri_Harivansh_Live_Poster_1920x1080.jpg", "ref-shri-harivansh-hero-poster"),
    (DL1 / "radha-vallabh-laal.jpg", "bg-radha-vallabh-laal"),
    (DL1 / "rdgm1.jpeg", "bg-rdgm-1"),
    (DL1 / "rdgm2.jpg", "bg-rdgm-2"),
    (DL1 / "skarshnimaharajJi.jpg", "bg-skarshni-maharaj"),
]

FLICKR_RE = re.compile(r"^5[45]\d{9}_[a-f0-9]+_o\.jpg$", re.I)

ALLOW_CALLIGRAPHY_SHEETS = [
    "Black-and-White Hindu Devotional Calligraphy Collection.png",
    "Elegant Devanagari Calligraphy Logo.png",
    "Four Devanagari Calligraphy Logos.png",
    "Monochrome Shri Krishna Calligraphy Collection.png",
    "Nine Radhe Calligraphy Designs.png",
    "Nine Radhe Calligraphy Designs-2.png",
    "Nine Radhe Calligraphy Emblems.png",
    "Nine Radhe Calligraphy Logo Designs.png",
    "चार कृष्ण-राधा कॅलिग्राफी लोगो.png",
    "चार शिवमय सुलेख प्रतीक.png",
    "श्री राम Calligraphy Emblem Collection.png",
    "श्री सीताराम_ चार भक्तिमय लोगो designs.png",
    "संकीर्तन_ Devnagari Calligraphic Elegance.png",
]


def probe_media(path: Path):
    try:
        out = subprocess.check_output(
            [
                "ffprobe", "-v", "error", "-select_streams", "v:0",
                "-show_entries", "stream=width,height,pix_fmt,r_frame_rate:format=duration",
                "-of", "json", str(path),
            ],
            text=True, timeout=15,
        )
        d = json.loads(out)
        st = (d.get("streams") or [{}])[0]
        dur = float((d.get("format") or {}).get("duration") or 0)
        return {
            "width": st.get("width", 0),
            "height": st.get("height", 0),
            "pixFmt": st.get("pix_fmt", ""),
            "fps": st.get("r_frame_rate", ""),
            "durationSec": round(dur, 2),
        }
    except Exception as e:
        return {"width": 0, "height": 0, "error": str(e)}


import tempfile


def _ffmpeg_scale_to_webp(src: Path, dest: Path, vf: str, q: int):
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = Path(tf.name)
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-vf", vf, "-frames:v", "1", str(tmp_png)],
            check=True,
        )
        subprocess.run(
            ["cwebp", "-quiet", "-q", str(q), "-m", "4", str(tmp_png), "-o", str(dest)],
            check=True,
        )
    finally:
        if tmp_png.exists():
            tmp_png.unlink()


def convert_webp_bg(src: Path, dest: Path, max_w=1920, max_h=1080, q=82):
    if not dest.exists() or dest.stat().st_size < 1024:
        vf = f"scale='min({max_w},iw)':'min({max_h},ih)':force_original_aspect_ratio=decrease"
        _ffmpeg_scale_to_webp(src, dest, vf, q)
    meta = probe_media(dest)
    return {
        "file": str(dest),
        "name": dest.name,
        "source": str(src),
        "size": [meta.get("width", 0), meta.get("height", 0)],
        "kb": round(dest.stat().st_size / 1024, 1),
    }


def convert_webp_cutout(src: Path, dest: Path, max_dim=1400, q=86):
    if not dest.exists() or dest.stat().st_size < 1024:
        vf = f"scale='min({max_dim},iw)':'min({max_dim},ih)':force_original_aspect_ratio=decrease"
        _ffmpeg_scale_to_webp(src, dest, vf, q)
    orig_meta = probe_media(src)
    meta = probe_media(dest)
    has_alpha = "a" in str(orig_meta.get("pixFmt", "")).lower()
    return {
        "file": str(dest),
        "name": dest.name,
        "source": str(src),
        "hasAlpha": has_alpha,
        "pixFmt": orig_meta.get("pixFmt", ""),
        "size": [meta.get("width", 0), meta.get("height", 0)],
        "kb": round(dest.stat().st_size / 1024, 1),
    }


def main():
    manifest = {
        "heroCutouts": [],
        "backgrounds": [],
        "calligraphySheets": [],
        "animations": [],
        "sfx": [],
        "excludedGuard": "Gemini_Generated_Image_*, *VNT*, *Silk*, *Saree*, food/delivery/cartoon",
    }

    for src, nm in ALLOW_HERO_CUTOUTS:
        if src.exists():
            info = convert_webp_cutout(src, CUTOUT_DIR / f"{nm}.webp")
            manifest["heroCutouts"].append(info)
            print(f"[CUTOUT] {nm:28s} {info['size']} alpha={info['hasAlpha']} {info['kb']} KB")

    for src, nm in ALLOW_NAMED_BG_FILES:
        if src.exists():
            info = convert_webp_bg(src, BG_DIR / f"{nm}.webp")
            manifest["backgrounds"].append(info)
            print(f"[BG]     {nm:28s} {info['size']} {info['kb']} KB")

    flickr_files = []
    for folder in (DOWNLOADS, DL1):
        if folder.is_dir():
            for f in sorted(folder.iterdir()):
                if f.is_file() and FLICKR_RE.match(f.name):
                    flickr_files.append(f)
    for idx, src in enumerate(flickr_files, 1):
        nm = f"darshan-hq-{idx:02d}-{src.stem.split('_')[0]}"
        info = convert_webp_bg(src, BG_DIR / f"{nm}.webp")
        manifest["backgrounds"].append(info)
        print(f"[DARSHN] {nm:28s} {info['size']} {info['kb']} KB")

    for idx, fn in enumerate(ALLOW_CALLIGRAPHY_SHEETS, 1):
        src = DOWNLOADS / fn
        if src.exists():
            slug = f"calligraphy-{idx:02d}"
            info = convert_webp_cutout(src, CALLI_DIR / f"{slug}.webp", max_dim=1600, q=84)
            info["id"] = slug
            info["label"] = fn
            manifest["calligraphySheets"].append(info)
            print(f"[CALLI]  {slug:28s} {info['size']} {info['kb']} KB <- {fn[:40]}")

    anim_candidates = []
    if NAAM_VIDS.is_dir():
        anim_candidates.extend(sorted(NAAM_VIDS.glob("*.mp4")))
    for extra in (
        DOWNLOADS / "Child_floating_among_clouds_46ae8621_1080p.mp4",
        DOWNLOADS / "tmps_d05ywd.mp4",
        DOWNLOADS / "Shri_Harivansh_RTMP_CBR_4500k.mp4",
    ):
        if extra.exists():
            anim_candidates.append(extra)
    for vp in anim_candidates:
        meta = probe_media(vp)
        meta.update({
            "path": str(vp),
            "name": vp.name,
            "sizeMB": round(vp.stat().st_size / (1024 * 1024), 2),
            "aspect": "9x16" if meta.get("height", 0) > meta.get("width", 0) else "16x9",
        })
        manifest["animations"].append(meta)
    print(f"[ANIMS]  Indexed {len(manifest['animations'])} MP4 animations")

    if SFX_DIR.is_dir():
        for f in sorted(SFX_DIR.iterdir()):
            if f.is_file() and f.suffix.lower() in (".wav", ".aif", ".aiff", ".mp3"):
                fl = f.name.lower()
                cat = "impact_boom" if any(k in fl for k in ("boom", "slam", "hit", "impact", "drop", "thud")) else (
                    "whoosh_sweep" if any(k in fl for k in ("whoosh", "swish", "sweep", "riser", "transition")) else (
                        "tonal_drone" if any(k in fl for k in ("cello", "tone", "chord", "horn", "brass", "bell", "chime", "cathedral", "gong")) else (
                            "atmosphere" if any(k in fl for k in ("wind", "flame", "fire", "water", "rain", "thunder", "ambience", "room", "chopper")) else "fx_misc"
                        )
                    )
                )
                manifest["sfx"].append({
                    "name": f.name,
                    "path": str(f),
                    "category": cat,
                    "kb": round(f.stat().st_size / 1024, 1),
                })
    print(f"[SFX]    Indexed {len(manifest['sfx'])} playable Sound Library SFX")

    manifest_path = OUT / "cloud-assets-manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nMANIFEST SAVED: {manifest_path}")
    print(
        f"Summary: cutouts={len(manifest['heroCutouts'])}, "
        f"backgrounds={len(manifest['backgrounds'])}, "
        f"calligraphy={len(manifest['calligraphySheets'])}, "
        f"animations={len(manifest['animations'])}, "
        f"sfx={len(manifest['sfx'])}"
    )


if __name__ == "__main__":
    main()
