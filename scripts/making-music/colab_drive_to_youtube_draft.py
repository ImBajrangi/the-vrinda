#!/usr/bin/env python3
"""
Vaani Cloud-to-Cloud YouTube Draft Uploader (Google Drive -> YouTube Data API v3).

Streams finished 4K (2160p) masters straight from Google Drive inside Colab directly into
YouTube Studio DRAFTS (`privacyStatus='private'`), attaches custom high-CTR thumbnails,
and sets full Hindi/English SEO titles, chapters, tags, and `containsSyntheticMedia`.

ZERO local Mac disk usage! ZERO hardcoded secrets!
Channel-locked strictly to Vaani (`UCSIwFMnCtIpZQC7u-gwOj5A`).

One-time OAuth setup (never commit/paste secrets):
  Put your Google Cloud Desktop OAuth `client_secret.json` at:
    /content/drive/MyDrive/Youtube - Vaani/.yt_oauth/client_secret.json
  (with YouTube Data API v3 enabled), then run with `--auth` once to save `token.json`.
  Or run `python3 colab_drive_to_youtube_draft.py --dry-run` to validate metadata without auth.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Dict, List

EXPECTED_CHANNEL_ID = "UCSIwFMnCtIpZQC7u-gwOj5A"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]

DRIVE_BASE = Path("/content/drive/MyDrive/Youtube - Vaani")
RENDERS_DIR = DRIVE_BASE / "4K_Renders_Wave1"
THUMBS_DIR = RENDERS_DIR / "thumbnails"
OAUTH_DIR = DRIVE_BASE / ".yt_oauth"
CLIENT_SECRET = OAUTH_DIR / "client_secret.json"
TOKEN_FILE = OAUTH_DIR / "token.json"

WAVE1_META: List[Dict] = [
    {
        "id": "04",
        "video": "04_Radha_Kripa_Kataksh_12m_4K.mp4",
        "thumb": "04_radha_kripa_kataksh_12m.jpg",
        "ai": True,
        "title": "Shri Radha Kripa Kataksh Stotram (4 Cycles · 12 Min) | 4K | श्री राधा कृपा कटाक्ष स्तोत्रम्",
        "description": (
            "श्री राधा कृपा कटाक्ष स्तोत्रम् — 4 पूर्ण आवृत्तियाँ (4K 2160p · 48 kHz Audio)\n"
            "ब्रह्माण्ड पुराण / ऊर्ध्वाम्नाय तंत्र से प्रामाणिक स्तोत्र पाठ।\n\n"
            "॥ अध्याय / Chapters ॥\n"
            "00:00 आवृत्ति 1 · मुनीन्द्रवृन्दवन्दिते त्रिलोकशोकहारिणि\n"
            "02:53 आवृत्ति 2 · मन की शांति हेतु\n"
            "05:45 आवृत्ति 3 · कृपा अनुभूति\n"
            "08:38 आवृत्ति 4 · पूर्णता एवं प्रणाम\n\n"
            "श्री राधा रानी की कृपा कटाक्ष जिस पर पड़ जाए उसका जीवन धन्य हो जाता है।\n"
            "कमेंट में लिखिए 'जय श्री राधे कृपा' 🌸🙏\n"
            "Note: Contains AI-generated devotional music/vocals arranged by वृन्दोपनिषद् वाणी.\n\n"
            "#RadhaKripaKataksh #RadhaStotram #ShriRadha #MunindraVrindaVandite #MorningStotra "
            "#SanskritMantra #Vrindavan #PeacefulChanting #Meditation #RadheRadhe #DailyPuja #Vrindopnishad #Vaani"
        ),
        "tags": [
            "Radha Kripa Kataksh Stotram", "Shri Radha Kripa Kataksh", "Radha Kripa Kataksh 4 Times",
            "Munindra Vrinda Vandite", "Powerful Radha Mantra", "Morning Stotra For Peace",
            "Vrindavan Radha Rani", "Sanskrit Stotram", "Vrindopnishad", "Vaani",
            "Brahma Muhurta Stotra", "4K Devotional", "Meditation Chanting",
        ],
    },
    {
        "id": "05",
        "video": "05_Divya_Ashtakam_23m_4K.mp4",
        "thumb": "05_divya_ashtakam_23m.jpg",
        "ai": True,
        "title": "6 Powerful Sanskrit Ashtakams & Stotras (23 Min · 4K) | युगलाष्टक · यमुनाष्टक · गोविन्दाष्टक",
        "description": (
            "प्रातः 4 बजे ब्रह्म मुहूर्त के 6 दिव्य संस्कृत अष्टकम् एवं स्तोत्र (4K 2160p · 48 kHz Audio)\n\n"
            "॥ अध्याय / Chapters ॥\n"
            "00:00 श्री युगलाष्टकम् (संपूर्ण 8 श्लोक) — श्री जीव गोस्वामी जी\n"
            "03:28 श्री यमुनाष्टकम् (संपूर्ण 8 श्लोक) — श्रीमद्वल्लभाचार्य महाप्रभु\n"
            "07:43 श्री गोविन्दाष्टकम् (संपूर्ण 8 श्लोक) — आदि शंकराचार्य जी\n"
            "12:06 प्रातःस्मरण × कृष्णकर्णामृतम् × महावाणी\n"
            "15:47 श्री राधाष्टक स्तोत्रम् — ब्रह्माण्ड पुराण\n"
            "19:18 सनत्कुमार संहिता × वंशी अलि × राधा चालीसा\n\n"
            "कमेंट में अपना प्रिय अष्टकम् लिखिए 🙏\n"
            "Note: Contains AI-generated devotional music/vocals arranged by वृन्दोपनिषद् वाणी.\n\n"
            "#Ashtakam #Yugalashtakam #Yamunashtakam #Govindashtakam #RadhaAshtakam "
            "#SanskritStotram #BrahmaMuhurta #MorningMantra #Vrindavan #DailyPuja #Vrindopnishad #Vaani"
        ),
        "tags": [
            "Divya Ashtakam Collection", "Shri Yugalashtakam", "Shri Yamunashtakam",
            "Shri Govindashtakam", "Radha Ashtakam", "Sanskrit Stotram Collection",
            "Adi Shankaracharya", "Vallabhacharya", "Jiva Goswami", "Brahma Muhurta",
            "Vrindopnishad", "Vaani", "4K Sanskrit Stotram",
        ],
    },
    {
        "id": "02",
        "video": "02_Akhand_Radha_Naam_30m_4K.mp4",
        "thumb": "02_akhand_radha_naam_30m.jpg",
        "ai": True,
        "title": "Akhand Radha Naam Mahakirtan (30 Min · 4K) | अखण्ड श्री राधा नाम कीर्तन | Nonstop Bhakti Dhun",
        "description": (
            "अखण्ड श्री राधा नाम महाकीर्तन — 30 मिनट नॉनस्टॉप (4K 2160p · 48 kHz Audio)\n\n"
            "॥ अध्याय / Chapters ॥\n"
            "00:00 हमारैं माई राधा नाम की टेक — श्री किशोरी अलि\n"
            "03:42 श्री राधे राधे गाऊँगी — तपस्विनी कृष्णा माँ\n"
            "06:36 युगल नाम महासंकीर्तन\n"
            "10:21 मोहन राधे राधे बैन बोलें — श्री भट्ट देवाचार्य जी\n"
            "15:15 अन्तिम श्वास — राधा नाम\n"
            "19:18 हरे कृष्ण × राधा रमण हरि बोल\n"
            "22:56 श्री राधे तेरी कृपा दृष्टि कब पाऊँ — श्री भक्तमाली जी\n"
            "26:46 श्री राधा नाम रटो दिन रैन — श्री रूप माधुरी जी\n\n"
            "सुबह या संध्या पूजा में चलाएँ — कमेंट में लिखिए 'जय श्री राधे' 🌸\n"
            "Note: Contains AI-generated devotional music/vocals arranged by वृन्दोपनिषद् वाणी.\n\n"
            "#RadhaNaam #AkhandKirtan #RadheRadhe #NonstopBhajan #30MinBhajan #Vrindavan "
            "#RadhaKrishna #MorningBhajan #PeacefulMusic #Meditation #Vrindopnishad #Vaani"
        ),
        "tags": [
            "Akhand Radha Naam", "Radha Naam Kirtan", "30 Min Nonstop Bhajan",
            "Radha Naam Dhun", "Yugal Naam Mahasankirtan", "Morning Puja Bhajan",
            "Radha Krishna Kirtan", "Hare Krishna Radha Raman", "Meditation Bhajan",
            "Vrindopnishad", "Vaani", "4K Kirtan",
        ],
    },
    {
        "id": "03",
        "video": "03_Braj_Holi_Jukebox_39m_4K.mp4",
        "thumb": "03_braj_holi_jukebox_39m.jpg",
        "ai": True,
        "title": "Nonstop Braj Holi & Rasiya Jukebox (36 Min · 4K) | आज बिरज में होरी रे रसिया | Barsana Dhamal",
        "description": (
            "ब्रज होली व रसिया महासंकलन — 36 मिनट नॉनस्टॉप (4K 2160p · 48 kHz Audio)\n"
            "आज बिरज में होरी रे रसिया, फागुन मास सुहायो, सूरदास, मीरा बाई एवं ब्रज मंडल धमाल।\n\n"
            "॥ अध्याय / Chapters ॥\n"
            "00:00 आज बिरज में होरी रे रसिया\n"
            "03:35 ब्रज में हरि होरी मचाई — सूरदास × रसिया\n"
            "06:34 फागुन मास सुहायो रसिया\n"
            "09:37 देखौ ब्रज के लोग नवल रसिया\n"
            "13:07 हो रसिया मैं तो सरन तिहारी\n"
            "16:29 श्री गिरिराज बास मैं पाऊँ\n"
            "20:13 हम ब्रज मंडल के रसिया\n"
            "23:30 बंधौ प्रेम की डोर रसिया\n"
            "26:57 ब्रजमंडल देस दिखाओ रसिया\n"
            "30:06 ब्रज की रज × रंगीलौ कान्ह\n"
            "33:27 मैं तो सांवरे के रंग रांची — मीरा बाई\n\n"
            "कमेंट में लिखिए 'राधे राधे' और बताइए आपका सबसे प्रिय रसिया कौन सा है 🎨🌸\n"
            "Note: Contains AI-generated devotional music/vocals arranged by वृन्दोपनिषद् वाणी.\n\n"
            "#BrajHoli2027 #HoliBhajan #AajBirajMeinHori #BarsanaHoli #VrindavanHoli "
            "#Rasiya #Fagun #RadhaKrishna #NonstopJukebox #BrajDhamal #MeeraBai #Surdas #Vrindopnishad #Vaani"
        ),
        "tags": [
            "Braj Holi Songs 2027", "Holi Bhajan Nonstop", "Aaj Biraj Mein Hori Re Rasiya",
            "Barsana Holi Geet", "Vrindavan Holi Rasiya", "Fagun Ke Bhajan",
            "Radha Krishna Holi Jukebox", "Braj Dhamal Songs", "Meera Bai", "Surdas",
            "Vrindopnishad", "Vaani", "4K Holi Bhajan",
        ],
    },
]


def load_credentials(force_auth: bool = False):
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow

    OAUTH_DIR.mkdir(parents=True, exist_ok=True)
    creds = None
    if TOKEN_FILE.exists() and not force_auth:
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token and not force_auth:
            creds.refresh(Request())
        else:
            if not CLIENT_SECRET.exists():
                raise FileNotFoundError(
                    f"Missing OAuth client_secret.json at {CLIENT_SECRET}. "
                    "Enable YouTube Data API v3 in Google Cloud Console and place Desktop OAuth JSON there."
                )
            flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT_SECRET), SCOPES)
            creds = flow.run_console() if hasattr(flow, "run_console") else flow.run_local_server(port=0, open_browser=False)
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
        try:
            os.chmod(TOKEN_FILE, 0o600)
        except Exception:
            pass
    return creds


def build_body(meta: Dict) -> Dict:
    return {
        "snippet": {
            "title": meta["title"][:100],
            "description": meta["description"][:5000],
            "tags": meta["tags"][:20],
            "categoryId": "10",
            "defaultLanguage": "hi",
            "defaultAudioLanguage": "hi",
        },
        "status": {
            "privacyStatus": "private",  # YouTube Studio DRAFT
            "selfDeclaredMadeForKids": False,
            "containsSyntheticMedia": bool(meta["ai"]),
        },
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Cloud-to-Cloud Drive -> YouTube Draft uploader")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--only", default="", help="Comma-separated IDs, e.g. 04,05")
    ap.add_argument("--auth", action="store_true")
    args = ap.parse_args()

    only = {x.strip() for x in args.only.split(",") if x.strip()}
    items = [m for m in WAVE1_META if not only or m["id"] in only]

    if args.dry_run:
        print(json.dumps([{"id": m["id"], "video": str(RENDERS_DIR / m["video"]), "thumb": str(THUMBS_DIR / m["thumb"]), "body": build_body(m)} for m in items], ensure_ascii=False, indent=2))
        return 0

    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    creds = load_credentials(force_auth=args.auth)
    yt = build("youtube", "v3", credentials=creds)
    ch = yt.channels().list(part="id,snippet", mine=True).execute().get("items", [])
    if not ch or ch[0]["id"] != EXPECTED_CHANNEL_ID:
        got = ch[0]["id"] if ch else "NONE"
        raise RuntimeError(f"SAFETY ABORT: authenticated channel {got} != Vaani ({EXPECTED_CHANNEL_ID})")
    print(f"CHANNEL_VERIFIED: {ch[0]['snippet']['title']} ({ch[0]['id']})", flush=True)
    if args.auth:
        return 0

    log_file = RENDERS_DIR / "youtube_drafts_uploaded.json"
    uploaded = json.loads(log_file.read_text()) if log_file.exists() else {}

    for m in items:
        jid = m["id"]
        if jid in uploaded:
            print(f"SKIP_ALREADY_UPLOADED {jid}: https://studio.youtube.com/video/{uploaded[jid]}/edit", flush=True)
            continue
        vp = RENDERS_DIR / m["video"]
        tp = THUMBS_DIR / m["thumb"]
        if not vp.exists():
            print(f"SKIP_MISSING_VIDEO {jid}: {vp}", flush=True)
            continue
        media = MediaFileUpload(str(vp), mimetype="video/mp4", chunksize=16 * 1024 * 1024, resumable=True)
        req = yt.videos().insert(part="snippet,status", body=build_body(m), media_body=media)
        print(f"UPLOADING {jid}: {vp.name} ({vp.stat().st_size/1048576:.1f} MB) -> YouTube DRAFT...", flush=True)
        resp = None
        while resp is None:
            st, resp = req.next_chunk()
            if st:
                print(f"  {jid} upload: {int(st.progress()*100)}%", flush=True)
        vid = resp["id"]
        if tp.exists():
            yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(tp), mimetype="image/jpeg")).execute()
            print(f"  {jid} thumbnail attached: {tp.name}", flush=True)
        uploaded[jid] = vid
        log_file.write_text(json.dumps(uploaded, indent=2), encoding="utf-8")
        print(f"DRAFT_DONE {jid}: https://studio.youtube.com/video/{vid}/edit", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
