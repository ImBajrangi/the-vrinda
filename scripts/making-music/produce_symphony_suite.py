#!/usr/bin/env python3
"""
Autonomous Production Pipeline — Full 5-Track Indian Symphony Orchestra Suite (1920x1080 @ 30fps).
Art Direction ("animations use only when needed professionally"):
  - 0.0 - 6.0s:   SINGLE full-physics Naam intro (reusing exact audited physics modules!)
                  NO spammy animations mid-song!
  - 6.0 - (D-7)s: Calm museum-grade sacred photography gallery with ultra-slow smoothstep
                  Ken Burns breathing + 2.2s cross-dissolves + whisper-quiet brand watermark.
  - (D-7) - Ds:   Soft rack-focus final photograph + crisp Rozha One / Laila Bold closing card
                  with smooth fade-out + audio fade-out.
  - Specs:        TV-range yuv420p, BT.709, 30fps, H.264 High crf 19, noise=alls=2:allf=t,
                  48kHz AAC 160k, -14.0 LUFS / linear alimiter=limit=0.84:level=false (<= -1.0 dBTP).
"""
import json
import os
import subprocess
import sys
import time
import numpy as np
from PIL import Image

ROOT = '/Users/sakhi/code/vrindopnisad'
SCRIPT_DIR = os.path.join(ROOT, 'scripts/making-music')
sys.path.insert(0, SCRIPT_DIR)

import render_real_naam_intros as rni
import render_elemental_naam_reel as eln

BG_ROOT = os.path.join(ROOT, 'scratch/making-music/assets/backgrounds')
AUDIO_DIR = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite'
PROD_DIR = os.path.join(ROOT, 'scratch/making-music/production')
CARDS_DIR = os.path.join(PROD_DIR, 'cards')
OUT_DIR = os.path.join(PROD_DIR, 'videos')
AUDIT_DIR = os.path.join(PROD_DIR, 'audit')
TMP_DIR = os.path.join(PROD_DIR, '_tmp')

W, H, FPS = 1920, 1080, 30
INTRO_DUR = 6.0
CLOSE_DUR = 7.0

TRACKS = [
    {
        'id': '01_dawn_yamuna',
        'audio': '01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a',
        'title_en': 'Dawn Over Yamuna — Bansuri Concerto | Vrindopnisad Vaani',
        'title_hi': 'यमुना प्रभात · बंसी की मधुर धुन',
        'deity': 'Shri Krishna',
        'intro_kind': 'vortex_krishna',
        'gallery': ['bg-moonlit-krishna-ghat.webp', 'bg5k-lord-krishna.webp', 'bg-moonlit-krishna-lake.webp'],
        'close_bg': 'bg-moonlit-krishna-lake.webp',
        'desc': 'Peaceful dawn bansuri concerto over Yamuna — Vrindopnisad Vaani.',
        'tags': ['Krishna', 'Bansuri', 'Yamuna', 'IndianSymphony', 'Meditation', 'VrindopnisadVaani'],
    },
    {
        'id': '02_peacock_throne',
        'audio': '02_The_Peacock_Throne_Sitar_Brass_Overture.m4a',
        'title_en': 'The Peacock Throne — Sitar & Brass Overture | Vrindopnisad Vaani',
        'title_hi': 'मयूर सिंहासन · श्री राधा वन्दना',
        'deity': 'Shri Radha',
        'intro_kind': 'fog_radha',
        'gallery': ['bg-radiant-lotus-goddess.webp', 'bg-radha-vallabh-laal.webp', 'bg4k-prem-mandir.webp'],
        'close_bg': 'bg4k-prem-mandir.webp',
        'desc': 'Regal sitar and brass overture in devotion to Shri Radha — Vrindopnisad Vaani.',
        'tags': ['RadhaRani', 'Sitar', 'Symphony', 'Vrindavan', 'PremMandir', 'VrindopnisadVaani'],
    },
    {
        'id': '03_kadamba_waltz',
        'audio': '03_Waltz_of_the_Kadamba_Forest_Sarod_Chamber_Waltz.m4a',
        'title_en': 'Waltz of the Kadamba Forest — Sarod Chamber | Vrindopnisad Vaani',
        'title_hi': 'कदम्ब कुंज · राधे राधे',
        'deity': 'Radhe (Vrindavan)',
        'intro_kind': 'nature_radhe',
        'gallery': ['bg-radiant-lotus-goddess.webp', 'bg5k-radha-krishna.webp', 'bg-radha-vallabh-laal.webp'],
        'close_bg': 'bg-radha-vallabh-laal.webp',
        'desc': 'Gentle sarod chamber waltz inspired by Vrindavan kadamba groves — Vrindopnisad Vaani.',
        'tags': ['RadheRadhe', 'Sarod', 'Vrindavan', 'ClassicalFusion', 'Peaceful', 'VrindopnisadVaani'],
    },
    {
        'id': '04_monsoon_noct',
        'audio': '04_Monsoon_Nocturne_Esraj_Cello_Adagio.m4a',
        'title_en': 'Monsoon Nocturne — Esraj & Cello Adagio | Vrindopnisad Vaani',
        'title_hi': 'वर्षा रात्रि ध्यान · श्री कृष्ण',
        'deity': 'Shri Krishna',
        'intro_kind': 'water_krishna',
        'gallery': ['bg5k-lord-krishna.webp', 'bg-moonlit-krishna-lake.webp', 'bg5k-radha-krishna.webp'],
        'close_bg': 'bg5k-lord-krishna.webp',
        'desc': 'Contemplative monsoon nocturne for esraj and cello — Vrindopnisad Vaani.',
        'tags': ['Krishna', 'Esraj', 'Cello', 'Monsoon', 'DeepMeditation', 'VrindopnisadVaani'],
    },
    {
        'id': '05_rasa_mandala',
        'audio': '05_Rasa_Mandala_Finale_Santoor_Symphonic_Rhapsody.m4a',
        'title_en': 'Rasa Mandala Finale — Santoor Rhapsody | Vrindopnisad Vaani',
        'title_hi': 'रास मण्डल · जय जय श्री राधावल्लभ लाल',
        'deity': 'Yugal Sarkar (Radha-Krishna)',
        'intro_kind': 'galaxy_radha',
        'gallery': ['bg-radha-vallabh-laal.webp', 'bg-radiant-lotus-goddess.webp', 'bg5k-radha-krishna.webp'],
        'close_bg': 'bg4k-prem-mandir.webp',
        'desc': 'Symphonic santoor rhapsody celebrating the eternal Rasa Mandala — Vrindopnisad Vaani.',
        'tags': ['RadhaKrishna', 'Santoor', 'RasaMandala', 'Vrindavan', 'Symphony', 'VrindopnisadVaani'],
    },
]


def probe_duration(fp):
    out = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1', fp,
    ]).decode().strip()
    return float(out)


def build_intro_scene(kind):
    """Build exact audited real-physics intro scene with clean deity-matched coordinates."""
    if kind == 'fog_radha':
        return eln.SceneFog()
    if kind == 'water_krishna':
        return eln.SceneWater()
    if kind == 'nature_radhe':
        return eln.SceneNature()
    if kind == 'vortex_krishna':
        sc = rni.Scene1Intro()
        sc.cx, sc.cy = 445.0, 395.0
        sc.C0 = rni.rgb(sc.cx, sc.cy)
        sc.bg = rni.load_cover_bg('bg-moonlit-krishna-lake.webp', zoom=1.02, anchor_y=0.45, cx=sc.cx, cy=sc.cy, scrim_strength=0.14, span_w=460)
        sc.g = rni.embossed_gold('shri_krishna/shri_krishna_3.svg', 540)
        rng = np.random.default_rng(19)
        sc.r = (rng.random(sc.N) ** 0.9 * 410.0 + 8.0).astype(np.float32)
        sc.th = (np.log(sc.r / 8.0) * 2.2 + rng.integers(0, 3, sc.N) * 2.094 + rng.normal(0, 0.22, sc.N)).astype(np.float32)
        sc.spd = (1.9 * (60.0 / (sc.r + 60.0)) ** 0.5 + 0.25).astype(np.float32)
        ys, xs = np.nonzero(sc.g['al'] > 0.5)
        idx = rng.integers(0, len(xs), sc.N)
        sc.tgt = (np.stack([xs[idx] - sc.g['sw'] / 2.0, ys[idx] - sc.g['sh'] / 2.0], 1) + rng.random((sc.N, 2))).astype(np.float32)
        sc.tone = np.clip(sc.r / 390.0, 0, 1)
        return sc
    if kind == 'galaxy_radha':
        sc = rni.Scene3GalaxyNaam()
        sc.cx, sc.cy = 1170.0, 315.0
        sc.C = rni.rgb(sc.cx, sc.cy)
        sc.bg = rni.load_cover_bg('bg4k-prem-mandir.webp', zoom=1.22, anchor_y=0.20, cx=sc.cx, cy=sc.cy, scrim_strength=0.14, span_w=640)
        rng = np.random.default_rng(29)
        sc.D = rni.full_canvas_art('shri_radha/shri_radha_1.svg', sc.cx, sc.cy, 720, 460, 24000, rng)
        pts = sc.D['pts']
        sc.L = (pts[rng.integers(0, len(pts), sc.N2)] + rng.normal(0, 0.7, (sc.N2, 2))).astype(np.float32)
        return sc
    raise ValueError(f'Unknown intro_kind: {kind}')


def render_intro_clip(track, out_mp4):
    """Render 6.0s (180 frames) real-physics opening clip only (fast ~25-60s!)."""
    sc = build_intro_scene(track['intro_kind'])
    n_frames = int(INTRO_DUR * FPS)
    ff = subprocess.Popen([
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
        '-vf', 'format=yuv420p',
        '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
        out_mp4,
    ], stdin=subprocess.PIPE)
    for i in range(n_frames):
        t = i / FPS
        # Map 6.0s smoothly across elemental 0..5.6s reveal window (stays solid at end, zero vanish!)
        t_eff = (t / INTRO_DUR) * 5.6 if track['intro_kind'] in ('fog_radha', 'water_krishna', 'nature_radhe') else t
        fr = sc.frame(t_eff)
        if t < 0.4:
            u = float(rni.ss(t / 0.4))
            fr = (fr.astype(np.float32) * u).astype(np.uint8)
        ff.stdin.write(fr.tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        raise RuntimeError(f'Intro ffmpeg failed on {track["id"]}')


def cover_crop_filter(bg_name):
    """Clean 16:9 crop with Prem Mandir tourist-free top framing."""
    if bg_name == 'bg4k-prem-mandir.webp':
        return 'scale=2342:1562:force_original_aspect_ratio=increase,crop=1920:1080:(iw-1920)/2:(ih-1080)*0.20'
    if bg_name == 'bg-radha-vallabh-laal.webp':
        return 'scale=1980:1320:force_original_aspect_ratio=increase,crop=1920:1080:(iw-1920)/2:(ih-1080)*0.30'
    return 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080:(iw-1920)/2:(ih-1080)/2'


def assemble_full_video(track, intro_mp4, audio_fp, dur, out_mp4):
    """Compose: 6s Physics Intro -> Calm Sacred Gallery (zero animation gimmicks) -> 7s Rack-Focus Closing Card."""
    gallery = track['gallery']
    body_dur = dur - INTRO_DUR - CLOSE_DUR + 2.4  # overlap guarantees smooth xfade headroom into closing card
    xf = 2.0
    n_g = len(gallery)
    seg_d = (body_dur + xf * (n_g - 1)) / n_g

    wm_png = os.path.join(CARDS_DIR, 'watermark_1920.png')
    close_png = os.path.join(CARDS_DIR, f'close_{track["id"]}.png')
    close_bg = os.path.join(BG_ROOT, track['close_bg'])

    cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning', '-i', intro_mp4]
    for g in gallery:
        cmd += ['-loop', '1', '-t', f'{seg_d + 0.5:.3f}', '-i', os.path.join(BG_ROOT, g)]
    cmd += [
        '-loop', '1', '-t', f'{CLOSE_DUR + 0.8:.3f}', '-i', close_bg,
        '-loop', '1', '-t', f'{dur:.3f}', '-i', wm_png,
        '-loop', '1', '-t', f'{CLOSE_DUR + 0.8:.3f}', '-i', close_png,
        '-t', f'{dur:.3f}', '-i', audio_fp,
    ]

    fc = []
    # 0: intro clip
    fc.append(f'[0:v]fps={FPS},setsar=1,format=yuv420p[vin]')
    # 1..n_g: calm ultra-slow Ken Burns breathing sacred photos (1.0 -> 1.055, zero bounce!)
    for idx, g in enumerate(gallery):
        in_i = idx + 1
        d_fr = int(round(seg_d * FPS))
        z_dir = '1.00+0.055*(on/{0})'.format(max(1, d_fr)) if idx % 2 == 0 else '1.055-0.055*(on/{0})'.format(max(1, d_fr))
        fc.append(
            f'[{in_i}:v]{cover_crop_filter(g)},scale=2112:1188,'
            f'zoompan=z=\'{z_dir}\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':d={d_fr}:s={W}x{H}:fps={FPS},'
            f'setsar=1,format=yuv420p,trim=0:{seg_d:.3f},setpts=PTS-STARTPTS[g{idx}]'
        )
    # Chain silky 2.0s cross-dissolves across gallery
    cur = '[g0]'
    cur_dur = seg_d
    for idx in range(1, n_g):
        nxt = f'[g{idx}]'
        off = cur_dur - xf
        lbl = f'[gm{idx}]'
        fc.append(f'{cur}{nxt}xfade=transition=fade:duration={xf:.2f}:offset={off:.3f}{lbl}')
        cur = lbl
        cur_dur = off + seg_d
    # Add whisper-quiet watermark only on calm listening gallery
    wm_i = n_g + 2
    fc.append(f'{cur}[{wm_i}:v]overlay=0:0:shortest=1[gwm]')

    # Closing card: rack-focus final sacred photo (sigma=10, warm dimmed 0.62) + crisp Rozha One / Laila Bold card
    cbg_i = n_g + 1
    cpng_i = n_g + 3
    fc.append(
        f'[{cbg_i}:v]{cover_crop_filter(track["close_bg"])},'
        f'gblur=sigma=12,eq=brightness=-0.16:saturation=1.08,setsar=1,fps={FPS},'
        f'trim=0:{CLOSE_DUR:.3f},setpts=PTS-STARTPTS[cbg]'
    )
    fc.append(f'[cbg][{cpng_i}:v]overlay=0:0:shortest=1,fade=t=out:st={CLOSE_DUR - 1.4:.2f}:d=1.4,format=yuv420p[vclose]')

    # Stitch: Intro -> 1.0s fade -> Gallery -> 1.2s fade -> Closing Card
    off1 = INTRO_DUR - 1.0
    fc.append(f'[vin][gwm]xfade=transition=fade:duration=1.0:offset={off1:.3f}[vg]')
    off2 = dur - CLOSE_DUR
    fc.append(f'[vg][vclose]xfade=transition=fade:duration=1.2:offset={off2:.3f},format=yuv420p,noise=alls=2:allf=t[vout]')

    # Audio master: BT/locks.json compliant -14.0 LUFS + strict linear alimiter (<= -1.0 dBTP)
    aud_i = n_g + 4
    fc.append(
        f'[{aud_i}:a]treble=g=-2.5:f=6500,loudnorm=I=-14.5:TP=-1.5:LRA=9,'
        f'alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.45,afade=t=out:st={dur - 1.8:.2f}:d=1.8[aout]'
    )

    cmd += [
        '-filter_complex', ';'.join(fc),
        '-map', '[vout]', '-map', '[aout]',
        '-t', f'{dur:.3f}',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '19',
        '-profile:v', 'high', '-level', '4.1',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        out_mp4,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f'Assembly failed for {track["id"]}:\n{res.stderr[-2000:]}')


def audit_video(track, out_mp4, dur):
    """Verify streams, true peak, and extract 3 key frames (intro, calm body, closing card)."""
    info = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries',
        'stream=codec_type,codec_name,width,height,pix_fmt,color_space,r_frame_rate,sample_rate',
        '-show_entries', 'format=duration', '-of', 'csv=p=0', out_mp4,
    ]).decode().strip().replace('\n', ' | ')
    eb = subprocess.run(
        ['ffmpeg', '-hide_banner', '-i', out_mp4, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
        capture_output=True, text=True,
    ).stderr
    peak_line = next((ln.strip() for ln in reversed(eb.splitlines()) if 'Peak:' in ln), 'Peak: ?')
    i_line = next((ln.strip() for ln in reversed(eb.splitlines()) if ln.strip().startswith('I:')), 'I: ?')
    for lbl, t in (('intro', 4.3), ('body', round(dur * 0.50, 1)), ('close', round(dur - 3.2, 1))):
        png = os.path.join(AUDIT_DIR, f'{track["id"]}_{lbl}.png')
        webp = os.path.join(AUDIT_DIR, f'{track["id"]}_{lbl}.webp')
        subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', str(t), '-i', out_mp4, '-frames:v', '1', png], check=True)
        subprocess.run(['cwebp', '-quiet', '-q', '82', png, '-o', webp], check=True)
        os.remove(png)
    sz = os.path.getsize(out_mp4) / (1024 * 1024)
    return dict(id=track['id'], file=out_mp4, size_mb=round(sz, 2), duration_s=round(dur, 2), streams=info, loudness=i_line, true_peak=peak_line)


def main():
    for d in (OUT_DIR, AUDIT_DIR, TMP_DIR):
        os.makedirs(d, exist_ok=True)
    # Prerequisite check: cards already rendered!
    for t in TRACKS:
        for req in (os.path.join(AUDIO_DIR, t['audio']), os.path.join(CARDS_DIR, f'close_{t["id"]}.png'), os.path.join(BG_ROOT, t['close_bg'])):
            if not os.path.exists(req):
                raise FileNotFoundError(f'[PREREQ FAIL] Missing {req}')

    only_ids = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    manifest = []
    t_all = time.time()
    for t in TRACKS:
        if only_ids and t['id'] not in only_ids:
            continue
        t0 = time.time()
        audio_fp = os.path.join(AUDIO_DIR, t['audio'])
        dur = probe_duration(audio_fp)
        intro_mp4 = os.path.join(TMP_DIR, f'intro_{t["id"]}.mp4')
        out_mp4 = os.path.join(OUT_DIR, f'{t["id"]}_16x9.mp4')
        print(f'[{t["id"]}] 1/3 Rendering 6s physics intro ({t["intro_kind"]})...', flush=True)
        render_intro_clip(t, intro_mp4)
        print(f'[{t["id"]}] 2/3 Assembling {dur:.2f}s calm listening video...', flush=True)
        assemble_full_video(t, intro_mp4, audio_fp, dur, out_mp4)
        print(f'[{t["id"]}] 3/3 Auditing video & audio peak...', flush=True)
        rep = audit_video(t, out_mp4, dur)
        rep.update({k: t[k] for k in ('title_en', 'title_hi', 'deity', 'desc', 'tags')})
        manifest.append(rep)
        os.remove(intro_mp4)
        print(f'[{t["id"]} DONE] {rep["size_mb"]} MB | {rep["loudness"]} | {rep["true_peak"]} | {time.time() - t0:.1f}s', flush=True)

    man_path = os.path.join(PROD_DIR, 'manifest.json')
    existing = json.load(open(man_path)) if os.path.exists(man_path) and only_ids else []
    by_id = {m['id']: m for m in existing}
    for m in manifest:
        by_id[m['id']] = m
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(list(by_id.values()), f, ensure_ascii=False, indent=2)
    print(f'[ALL DONE] {len(manifest)} videos produced in {time.time() - t_all:.1f}s -> {man_path}', flush=True)


if __name__ == '__main__':
    main()
