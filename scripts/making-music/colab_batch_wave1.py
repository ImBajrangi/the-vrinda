#!/usr/bin/env python3
"""
Vaani Wave 1 — Full 4K (3840x2160 @ 30fps) Colab GPU Batch Orchestrator
Authored directly in-repo (imports colab_vaani_4k_renderer.py verbatim).

Renders all 4 Wave 1 flagship videos end-to-end directly on Colab GPU (A100/L4/T4):
  1. 04_Radha_Kripa_Kataksh_12m_4K.mp4  (kataksh_ruby   | shri_radha_3.svg)
  2. 05_Divya_Ashtakam_23m_4K.mp4       (ashtakam_amber | ashtakam_1.svg)
  3. 02_Akhand_Radha_Naam_30m_4K.mp4    (yamuna_pearl   | jai_shri_radhe_1.svg)
  4. 03_Braj_Holi_Jukebox_39m_4K.mp4    (holi_gulal     | holi_rasiya_1.svg)

Audio sources:
  - 04: 4x seamless acrossfade of Drive WAV 05_sanskrit-mashups/01_radha-kripa-kataksh.wav
  - 05/02/03: fetched directly from public https://vrindopnishad.in/audio/... (HTTP 200),
              assembled with 2.5s sinusoidal acrossfade, normalized -14.0 LUFS / -1.2 dBTP @ 48 kHz.
Video plates:
  - 15 visually audited 4096x2730 (4K+) pure deity/aarti/abhishek/temple/saints-only photos
    already present in Drive Instagram_Sacred_Photos/ (per-video ordered opener!).
Output:
  - Rendered atomically on local Colab SSD -> automated ffprobe BT.709 gate -> verified copy
    to Drive 4K_Renders_Wave1/ -> removes local SSD temp MP4 to stay well below disk cap.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import List

SCRIPT_DIR = Path(__file__).resolve().parent
DRIVE_BASE = Path("/content/drive/MyDrive/Youtube - Vaani")
IG_DIR = DRIVE_BASE / "production-videos/Instagram_Sacred_Photos"
SVG_DIR = DRIVE_BASE / "production-videos/04_Naam_SVG_and_Animation_Studio/svgs"
WAV_RKK = DRIVE_BASE / "production-videos/06_Release_Pack_Master_WAVs/05_sanskrit-mashups/01_radha-kripa-kataksh.wav"
OUT_DRIVE = DRIVE_BASE / "4K_Renders_Wave1"
WORK = Path("/content/vaani_wave1_4k")
CDN = "https://bhav.vrindopnishad.in/audio"

# 15 pixel-audited 4096x2730 pure sacred photos (zero lay crowds, zero non-Vedic, zero text)
VERIFIED_IG_PLATES = {
    "thakur_lotus":   "DgT92R1oAb6/08.jpg",
    "abhishek_gold":  "DgcKoWzktOR/08.jpg",
    "maharaj_saff":   "DgZjyOeoJEk/01.jpg",
    "chhappan_bhog":  "Df1EUe3ks8L/04.jpg",
    "altar_pranam":   "DgcKoWzktOR/01.jpg",
    "tilak_seva":     "DgJs7OCoBrr/04.jpg",
    "maharaj_katha":  "Df8tMD0oMcY/01.jpg",
    "sants_three":    "Dgt4RK3kunZ/08.jpg",
    "sants_two_a":    "Dgt4RK3kunZ/04.jpg",
    "sants_two_b":    "DgRZmmtoJOn/04.jpg",
    "sants_two_c":    "DgWyZJ9IDxC/01.jpg",
    "white_deities":  "DgZjyOeoJEk/04.jpg",
    "aarti_deities":  "DgWyZJ9IDxC/04.jpg",
    "peacock_deities":"DgWyZJ9IDxC/08.jpg",
    "arch_deities":   "DgT92R1oAb6/01.jpg",
}

JOBS = [
    {
        "id": "04",
        "out_name": "04_Radha_Kripa_Kataksh_12m_4K.mp4",
        "theme": "kataksh_ruby",
        "svg_rel": "shri_radha/shri_radha_3.svg",
        "shot_dur": 14.0,
        "xf": 1.6,
        "title_every": 240.0,
        "plates": [
            "thakur_lotus", "abhishek_gold", "maharaj_saff", "chhappan_bhog",
            "altar_pranam", "tilak_seva", "maharaj_katha", "sants_three",
            "white_deities", "aarti_deities", "sants_two_a", "sants_two_b",
            "peacock_deities", "arch_deities", "sants_two_c",
        ],
        "wav_repeat": 4,
        "tracks": [],
    },
    {
        "id": "05",
        "out_name": "05_Divya_Ashtakam_23m_4K.mp4",
        "theme": "ashtakam_amber",
        "svg_rel": "ashtakam/ashtakam_1.svg",
        "shot_dur": 16.0,
        "xf": 1.8,
        "title_every": 280.0,
        "plates": [
            "altar_pranam", "tilak_seva", "maharaj_katha", "sants_three",
            "aarti_deities", "chhappan_bhog", "thakur_lotus", "sants_two_a",
            "peacock_deities", "white_deities", "maharaj_saff", "sants_two_b",
            "arch_deities", "abhishek_gold", "sants_two_c",
        ],
        "tracks": [
            "divya-ashtakam-mahasankalan/w10-02-yugalashtakam-8v.mp3",
            "divya-ashtakam-mahasankalan/w10-05-yamunashtakam-8v.mp3",
            "divya-ashtakam-mahasankalan/w10-06-govindashtakam-8v.mp3",
            "divya-ashtakam-mahasankalan/w10-07-nimbarka-bilvamangal-stotra.mp3",
            "divya-ashtakam-mahasankalan/w10-08-brahmanda-radha-ashtaka-stotra.mp3",
            "divya-ashtakam-mahasankalan/w10-09-vanshi-ali-sanatkumar-stuti.mp3",
        ],
    },
    {
        "id": "02",
        "out_name": "02_Akhand_Radha_Naam_30m_4K.mp4",
        "theme": "yamuna_pearl",
        "svg_rel": "jai_shri_radhe/jai_shri_radhe_1.svg",
        "shot_dur": 15.0,
        "xf": 1.8,
        "title_every": 300.0,
        "plates": [
            "maharaj_saff", "white_deities", "sants_three", "thakur_lotus",
            "altar_pranam", "maharaj_katha", "abhishek_gold", "sants_two_a",
            "aarti_deities", "chhappan_bhog", "tilak_seva", "sants_two_b",
            "peacock_deities", "arch_deities", "sants_two_c",
        ],
        "tracks": [
            "radha-yugal-naam-mahakirtan/w7-01-radha-naam-ki-tek-mahakirtan.mp3",
            "radha-yugal-naam-mahakirtan/w7-02-shri-radhe-radhe-gaungi-josh.mp3",
            "radha-yugal-naam-mahakirtan/w7-03-yugal-naam-mahanad-kirtan.mp3",
            "radha-yugal-naam-mahakirtan/w7-04-mohan-radhe-bain-bolen-kirtan.mp3",
            "radha-yugal-naam-mahakirtan/w7-05-antim-shwas-radha-naam-kirtan.mp3",
            "radha-yugal-naam-mahakirtan/w7-06-hare-krishna-radha-raman-mahakirtan.mp3",
            "radha-yugal-naam-mahakirtan/w7-07-shri-radhe-teri-kripa-drishti-bhaktamali.mp3",
            "radha-yugal-naam-mahakirtan/w7-08-radha-naam-rato-din-rain-roop-madhuri.mp3",
        ],
    },
    {
        "id": "03",
        "out_name": "03_Braj_Holi_Jukebox_39m_4K.mp4",
        "theme": "holi_gulal",
        "svg_rel": "holi_rasiya/holi_rasiya_1.svg",
        "shot_dur": 12.0,
        "xf": 1.5,
        "title_every": 240.0,
        "plates": [
            "abhishek_gold", "chhappan_bhog", "aarti_deities", "thakur_lotus",
            "peacock_deities", "maharaj_saff", "white_deities", "altar_pranam",
            "arch_deities", "sants_two_c", "tilak_seva", "maharaj_katha",
            "sants_three", "sants_two_a", "sants_two_b",
        ],
        "tracks": [
            "braj-rasiya-mahadhamal/w8c-04-aaj-biraj-mein-hori-huranga-dhamal.mp3",
            "albums/braj-ki-hori.mp3",
            "braj-rasiya-mahadhamal/w8c-02-fagun-maas-suhayo-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-01-dekhau-braj-ke-log-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-03-ho-rasiya-main-to-saran-tihari-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-05-shri-giriraj-bas-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-06-hum-braj-mandal-ke-rasiya-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-07-bandho-prem-ki-dor-dhamal.mp3",
            "braj-rasiya-mahadhamal/w8c-08-brajmandal-des-dikhao-rasiya-dhamal.mp3",
            "rasik-yugal-mahavrund/w6-04-braj-ki-raj-rangilo-kanh-chorus.mp3",
            "albums/rang-ranchi.mp3",
        ],
    },
]


def _is_valid_mp3(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 500_000:
        return False
    head = path.read_bytes()[:32].lstrip()
    if head.startswith((b"<!", b"<html", b"<HTML", b"{")):
        return False
    return True


def download_track(rel: str, dst: Path) -> Path:
    if _is_valid_mp3(dst):
        return dst
    if dst.exists():
        dst.unlink()
    dst.parent.mkdir(parents=True, exist_ok=True)
    url = f"{CDN}/{rel}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        if "text/html" in ctype or "application/json" in ctype:
            raise RuntimeError(f"Expected binary audio, got {ctype} from {url}")
        with open(dst, "wb") as f:
            shutil.copyfileobj(resp, f)
    if not _is_valid_mp3(dst):
        sz = dst.stat().st_size if dst.exists() else 0
        dst.unlink(missing_ok=True)
        raise RuntimeError(f"Invalid/non-audio download: {url} ({sz}B)")
    return dst


def build_seamless_m4a(inputs: List[Path], out_m4a: Path, xfade_s: float = 2.5) -> Path:
    if out_m4a.exists() and out_m4a.stat().st_size > 1_000_000:
        return out_m4a
    cmd = ["ffmpeg", "-v", "error", "-y"]
    for p in inputs:
        cmd += ["-i", str(p)]
    if len(inputs) == 1:
        fc = "[0:a]loudnorm=I=-14.0:TP=-1.2:LRA=11,alimiter=limit=0.84:level=false,aresample=48000[a]"
    else:
        parts = []
        prev = "[0:a]"
        for i in range(1, len(inputs)):
            nxt = f"[{i}:a]"
            lbl = f"[m{i}]" if i < len(inputs) - 1 else "[m]"
            parts.append(f"{prev}{nxt}acrossfade=d={xfade_s}:c1=tri:c2=tri{lbl}")
            prev = lbl
        parts.append("[m]loudnorm=I=-14.0:TP=-1.2:LRA=11,alimiter=limit=0.84:level=false,aresample=48000[a]")
        fc = ";".join(parts)
    cmd += ["-filter_complex", fc, "-map", "[a]", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2", str(out_m4a)]
    subprocess.run(cmd, check=True)
    return out_m4a


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT_DRIVE.mkdir(parents=True, exist_ok=True)
    status_path = WORK / "batch_status.json"
    status = json.loads(status_path.read_text()) if status_path.exists() else {}

    # Stage all 15 audited 4K+ plates locally once
    plates_cache = WORK / "plates_cache"
    plates_cache.mkdir(parents=True, exist_ok=True)
    for key, rel in VERIFIED_IG_PLATES.items():
        dst = plates_cache / f"{key}.jpg"
        if not dst.exists():
            src = IG_DIR / rel
            if not src.exists():
                raise FileNotFoundError(f"Missing Drive plate: {src}")
            shutil.copy2(src, dst)
    print(f"STAGED_PLATES_OK: {len(VERIFIED_IG_PLATES)}/15", flush=True)

    # Filter jobs via optional env var ONLY_JOBS=04,05 and PARALLEL=1|2 (L4 handles 2 cleanly!)
    only = {x.strip() for x in os.environ.get("ONLY_JOBS", "").split(",") if x.strip()}
    workers = max(1, min(2, int(os.environ.get("PARALLEL", "2"))))
    renderer = SCRIPT_DIR / "colab_vaani_4k_renderer.py"
    if not renderer.exists():
        raise FileNotFoundError(f"Missing renderer: {renderer}")

    status_lock = threading.Lock()
    active_jobs = [j for j in JOBS if not only or j["id"] in only]

    def run_one(job: dict) -> str:
        jid = job["id"]
        out_drive = OUT_DRIVE / job["out_name"]
        with status_lock:
            done_flag = status.get(jid, {}).get("done")
        if done_flag and out_drive.exists() and out_drive.stat().st_size > 100_000_000:
            print(f"SKIP_ALREADY_DONE {jid}: {out_drive}", flush=True)
            return jid

        t0 = time.time()
        print(f"=== START JOB {jid}: {job['out_name']} [{job['theme']}] ===", flush=True)

        job_plates = WORK / f"plates_{jid}"
        if job_plates.exists():
            shutil.rmtree(job_plates)
        job_plates.mkdir(parents=True)
        for idx, pk in enumerate(job["plates"]):
            os.symlink(plates_cache / f"{pk}.jpg", job_plates / f"{idx:02d}.jpg")

        aud_m4a = WORK / f"audio_{jid}.m4a"
        if job.get("wav_repeat"):
            if not WAV_RKK.exists():
                raise FileNotFoundError(f"Missing Drive WAV: {WAV_RKK}")
            local_wav = WORK / "rkk_src.wav"
            if not local_wav.exists():
                shutil.copy2(WAV_RKK, local_wav)
            build_seamless_m4a([local_wav] * job["wav_repeat"], aud_m4a, xfade_s=2.0)
        else:
            src_mp3s = [download_track(rel, WORK / "dl_audio" / Path(rel).name) for rel in job["tracks"]]
            build_seamless_m4a(src_mp3s, aud_m4a, xfade_s=2.5)
        print(f"AUDIO_READY {jid}: {aud_m4a} ({aud_m4a.stat().st_size/1048576:.1f} MB)", flush=True)

        local_svg = WORK / f"svg_{jid}.svg"
        shutil.copy2(SVG_DIR / job["svg_rel"], local_svg)
        local_out = WORK / job["out_name"]
        job_log = WORK / f"job_{jid}.log"

        cmd = [
            sys.executable, "-u", str(renderer),
            "--audio", str(aud_m4a),
            "--svg", str(local_svg),
            "--plates-dir", str(job_plates),
            "--out", str(local_out),
            "--copy-to", str(out_drive),
            "--theme", job["theme"],
            "--shot-dur", str(job["shot_dur"]),
            "--xf", str(job["xf"]),
            "--title-every", str(job["title_every"]),
            "--fps", "30",
        ]
        with open(job_log, "w") as lf:
            subprocess.run(cmd, check=True, stdout=lf, stderr=subprocess.STDOUT)

        if out_drive.exists() and local_out.exists() and out_drive.stat().st_size == local_out.stat().st_size:
            sz = out_drive.stat().st_size
            local_out.unlink()
            with status_lock:
                status[jid] = {"done": True, "out": str(out_drive), "bytes": sz, "sec": round(time.time() - t0, 1)}
                status_path.write_text(json.dumps(status, indent=2))
            print(f"JOB_COMPLETE {jid} -> {out_drive} ({sz/1048576:.1f} MB) in {(time.time()-t0)/60:.1f}m", flush=True)
        else:
            raise RuntimeError(f"Drive copy verification failed for {jid}")
        return jid

    print(f"BATCH_START workers={workers} jobs={[j['id'] for j in active_jobs]}", flush=True)
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(run_one, j): j["id"] for j in active_jobs}
        for fut in as_completed(futs):
            jid = futs[fut]
            fut.result()  # propagate any error loudly

    (WORK / "BATCH_ALL_4K_DONE").write_text(json.dumps(status, indent=2))
    print("\nBATCH_ALL_4K_DONE", flush=True)


if __name__ == "__main__":
    main()
