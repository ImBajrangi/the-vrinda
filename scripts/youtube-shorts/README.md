# Vaani Automated YouTube Shorts Pipeline (10/10 Locked Stack)

End-to-end automated pipeline covering all **`114` owned tracks**, **`84` visually audited upright portraits**, **beat-locked vibe transitions**, **zero-bounce smoothstep zoom**, **BT.709 cinema color grading**, **snappy isotropic blur-morph captions with per-cue relative-color outlines**, and **official YouTube Data API v3 uploads** locked strictly to **Vaani (`UCSIwFMnCtIpZQC7u-gwOj5A`)**.

> **Security:** Never commit `client_secret.json` or `token.json` to Git. Keep them strictly inside `~/.config/vrindopnisad-yt/` (`chmod 600`).

---

## Locked Automation Flow

```mermaid
flowchart LR
  A["public/audio/ (114 tracks)"] --> B["auto_director.py"]
  B --> C["shorts-catalog.json (Hindi titles, BPM, hook, deity, style)"]
  C --> D["batch_produce_shorts.py (locks.json 10/10 gate)"]
  E["curated_portrait_pool.json (84 portraits)"] --> F["make_montage_short.py"]
  D --> F
  F --> G{"Verified .srt exists?"}
  G -->|Yes| H["add_animated_captions.py (v2.2 blur, v1.2 relative outline, v1.0 relay)"]
  G -->|No| I["Clean visual Short (no bad auto-ASR)"]
  H --> J["<id>-final.mp4 + <id>.json"]
  I --> J
  J --> K["shorts-state.json (resumable, zero dupes)"]
  K -->|Optional --upload| L["upload_short.py (YouTube Data API v3 -> Vaani)"]
```

---

## 1-Command Daily Usage (Mac)

```bash
# Next 5 unrendered Shorts (default: borderless phrase mode, VideoToolbox --hw)
./scripts/youtube-shorts/run_shorts_pipeline.sh

# Next 10 Shorts using frozen pill lyric mode
./scripts/youtube-shorts/run_shorts_pipeline.sh 10 lyric

# Single hero chant word test on one specific track
python3 scripts/youtube-shorts/batch_produce_shorts.py \
  --only w7-01-radha-naam-ki-tek-mahakirtan --caption-mode word --hw --force

# Re-scan public/audio/ after adding new tracks
./scripts/youtube-shorts/run_shorts_pipeline.sh refresh
```

---

## Optional Hands-Free Upload Setup (~5 min, One-Time)

1. [Google Cloud Console](https://console.cloud.google.com/) → enable **YouTube Data API v3**.
2. **OAuth consent screen** → External → add your Google account as **Test User**.
3. **Credentials → Create OAuth client ID → Desktop app** → download JSON:
   ```bash
   mkdir -p ~/.config/vrindopnisad-yt && chmod 700 ~/.config/vrindopnisad-yt
   mv ~/Downloads/client_secret_*.json ~/.config/vrindopnisad-yt/client_secret.json
   chmod 600 ~/.config/vrindopnisad-yt/client_secret.json
   python3 -m pip install --user google-api-python-client google-auth-oauthlib google-auth-httplib2
   python3 scripts/youtube-shorts/upload_short.py --auth
   ```
4. Then run render + direct upload to Vaani (`private` draft for quick check, or edit to `public`):
   ```bash
   ./scripts/youtube-shorts/run_shorts_pipeline.sh 2 phrase 1
   ```

---

## Hands-Free Daily Cron on Oracle Cloud (`129.203.20.231`)

Copy the suite + audited portraits + OAuth creds (`chmod 600`), then add a low-priority daily cron (`nice -n 19` keeps your 3 live 24/7 streams completely unaffected!):

```cron
30 4 * * * cd /opt/vaani-live && nice -n 19 python3 scripts/youtube-shorts/batch_produce_shorts.py --limit 1 --caption-mode phrase --upload --privacy private >> /opt/vaani-live/shorts.log 2>&1
```

---

## Key Files
- `locks.json` — **10/10 frozen segment registry** (verified before every batch run!)
- `REFERENCE-GEETA.md` — Full technical, acoustic, color, and motion documentation of all **11** analyzed references
- `presets.json` — 10 style presets & 5 EQ profiles (`-14.0 LUFS / -1.0 dBTP`)
- `curated_portrait_pool.json` — 84 visually audited deity-pure upright portraits
- `shorts-catalog.json` — All 114 owned tracks mapped with canonical Devanagari titles, poet credits, BPM, and peak hook timestamps
- `studio_gui.py` — Secondary optional local GUI (`http://127.0.0.1:4321`)
