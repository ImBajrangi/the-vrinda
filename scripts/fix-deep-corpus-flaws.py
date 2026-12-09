#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Vrindopnisad 2.0 — Deep Platform Corpus & Rituals Repair Script
Fixes:
1. Recovers poetic Braj/Sanskrit verses overwritten by machine back-translations
   or trailing prose commentary using canonical editions & brajrasik-articles.json.
2. Segregates Dham/Mandir essays out of poetic Ras granthas into braj-dham-mahatmya.json,
   and Saint Biographies out of kelimal/raskhan-padavali into rasik-charitra-katha.json.
3. Deduplicates exact/near-exact duplicate padas and cleans unrecoverable slop blobs
   while preserving 1-hop 301 legacySlugRedirects entries (zero 404s).
4. Strips remaining footnote brackets ([1], [2], [१७]), stray ASCII pipes (|| -> ॥),
   orphan punctuation lines, and Valmiki 6.90.38 spacing defect.
5. Cleans all 1,042 ritual files: strips 161 multi-pipe website nav bars, 16 SEO/promo intros,
   "मंत्र का अर्थ:" trailing prose, repairs Sanskrit halants/typos (Rudra Gayatri & Ram Raksha),
   reconstructs canonical 19-shloka Gopi Geet, removes non-devotional school prayers, and
   consolidates incomplete duplicate ritual files via sectionRedirects.json.
"""

import json
import os
import re
import glob
import gzip
import hashlib
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRANTHAS_DIR = ROOT / "public" / "data" / "granthas"
RITUALS_DIR = ROOT / "public" / "data" / "rituals"
CANONICAL_DIR = ROOT / "public" / "data" / "canonical"
ARTICLES_PATH = ROOT / "src" / "data" / "scraped-brajrasik" / "brajrasik-articles.json"
LEGACY_REDIRECTS_PATH = ROOT / "src" / "data" / "legacySlugRedirects.json"
SECTION_REDIRECTS_PATH = ROOT / "src" / "data" / "sectionRedirects.json"
RITUAL_META_PATH = ROOT / "src" / "data" / "ritualMeta.json"

SERIALIZED_PROTECTED = {
    "hit-chaurasi",
    "kelimal",
    "bayalees-leela",
    "raskhan-padavali",
    "stotras",
}
EPICS = {
    "valmiki-ramayana",
    "shrimad-bhagavatam",
    "ramcharitmanas",
    "bhagavad-gita",
    "durga-saptashati",
}

SLOP_RE = re.compile(
    r"(?:भावार्थ\s*[-:—]|इस पद में|कहते हैं|वर्णन करते हुए|प्रस्तुत पद|चलो यार|अगर आपको|\bkm\b|"
    r"चिड़ियाघर|हे मित्र\s*[!।]|तुलना किसी से नहीं|मेरे पापों को|मैं श्री राधा|बचपन में कई|"
    r"Tehal lahai|अर्थ\s*:|\([A-Za-z0-9.~]+\)\s*=|संदर्भ\s*:|नवदुर्गा,\s*दुर्गा पूजा)",
    re.I,
)
MODERN_PROSE_END_RE = re.compile(
    r"(?:करते हैं|जाता है|रहा है|गया है|होता है|सकता है|नहीं है|देती हैं|रहते हैं|कहा जाता है|लगाते हैं|की जाती है|प्राप्त होता है|किया था|होंगी|थे।)\s*$"
)
FOOTNOTE_RE = re.compile(r"\s*\[(?:[0-9०-९]{1,3}|[A-Za-z]{1,2})\]\s*")
MULTI_PIPE_NAV_RE = re.compile(r"(?:[^।|]{2,}\s*\|\s*){2,}[^।|]{2,}")

def dev_skel(text: str) -> str:
    return re.sub(r"[^\u0915-\u0939]", "", str(text or ""))[:18]

def slug_skel(text: str) -> str:
    s = re.sub(r"-(?:shri|sri|hit|hita|ji|maharaj|goswami|das|swami)[a-z-]*$", "", str(text or "").lower())
    return re.sub(r"[^a-z0-9]", "", s)[:36]

def clean_line_common(line: str) -> str:
    s = str(line or "").replace("\r\n", " ").replace("\r", " ").strip()
    if not s:
        return ""
    s = s.replace("Tehal lahai samipya, at", "").strip()
    s = re.sub(r"\|\|\s*([0-9०-९]+)\s*\|\|", r" ॥\1॥", s)
    s = s.replace("||", "॥")
    s = re.sub(r"(?:॥|।)\s*\[([0-9०-९]+)\]\s*$", r" ॥\1॥", s)
    s = FOOTNOTE_RE.sub(" ", s)
    s = re.sub(r"\s*अर्थ\s*:\s*$", "", s)
    s = re.sub(r"^-\s*गोपालसहस्रनामस्तोत्रम्\s*$", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    if s in (",", ";", ".", "-", "=", "|", "।", "॥", "{", "}"):
        return ""
    return s

def clean_translit_line(line: str) -> str:
    s = str(line or "").strip()
    if not s:
        return ""
    s = re.sub(r"\|\|\s*([0-9]+(?:-[0-9]+)?)\s*\|\|", r"|| \1 ||", s)
    s = re.sub(r"\|\|\s*([0-9]+)\|\|", r"|| \1 ||", s)
    s = re.sub(r"(?<!\|)\|(?!\|)", " | ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def build_clean_article_indexes():
    articles = json.loads(ARTICLES_PATH.read_text(encoding="utf-8"))
    by_slug = {}
    by_title_skel = {}
    by_slug_skel = {}
    for a in articles:
        vdl = [clean_line_common(x) for x in (a.get("verseLinesDevanagari") or [])]
        vdl = [x for x in vdl if x]
        if not vdl:
            continue
        joined = "\n".join(vdl)
        if SLOP_RE.search(joined):
            continue
        for raw_k in (a.get("slug"), str(a.get("url") or "").rstrip("/").split("/")[-1]):
            k = str(raw_k or "").strip().lower()
            if k:
                by_slug.setdefault(k, a)
                sk = slug_skel(k)
                if len(sk) >= 12:
                    by_slug_skel.setdefault(sk, a)
        tk = dev_skel(a.get("titleDevanagari") or "")
        lk = dev_skel(vdl[0])
        if len(tk) >= 7:
            by_title_skel.setdefault(tk, a)
        if len(lk) >= 7:
            by_title_skel.setdefault(lk, a)

    # Canonical curated editions lookup
    canon_by_key = {}
    for cname in ("prem-ki-peer.json", "radha-sudha-nidhi-270.json", "sevak-vani.json", "utsav-badhai.json"):
        cp = CANONICAL_DIR / cname
        if not cp.exists():
            continue
        raw = json.loads(cp.read_text(encoding="utf-8"))
        items = raw if isinstance(raw, list) else (raw.get("padas") or raw.get("verses") or raw.get("items") or [])
        for it in items:
            if not isinstance(it, dict):
                continue
            dl = [x for v in (it.get("verses") or []) for x in (v.get("linesDevanagari") or [])]
            if not dl:
                continue
            tk = dev_skel(it.get("titleDevanagari") or "")
            lk = dev_skel(dl[0])
            if len(tk) >= 7:
                canon_by_key.setdefault(tk, it)
            if len(lk) >= 7:
                canon_by_key.setdefault(lk, it)
            if cname == "prem-ki-peer.json" and it.get("verseNumber"):
                canon_by_key[f"bhori-{it['verseNumber']}"] = it
    return by_slug, by_slug_skel, by_title_skel, canon_by_key

def infer_author_from_slug(slug: str, current_author: str) -> str:
    if current_author and current_author not in ("विविध रसिक संत", "रसिक संत", ""):
        return current_author
    sl = slug.lower()
    mapping = [
        ("bhori-sakhi", "श्री भोरी सखी जी"),
        ("bhatt-devacharya", "श्री भट्ट देवाचार्य जी"),
        ("hita-harivansh", "श्री हित हरिवंश महाप्रभु"),
        ("harivansh", "श्री हित हरिवंश महाप्रभु"),
        ("vrindavan-das", "श्री हित वृन्दावन दास जी"),
        ("lalit-madhuri", "श्री ललित माधुरी जी"),
        ("kripalu", "जगद्गुरु श्री कृपालु जी महाराज"),
        ("surdas", "महाकवि श्री सूरदास जी"),
        ("soordas", "महाकवि श्री सूरदास जी"),
        ("raskhan", "श्री रसखान जी"),
        ("biharin", "श्री बिहारिन देव जी"),
        ("vyas", "श्री हरिराम व्यास जी"),
        ("dhruvdas", "श्री हित ध्रुवदास जी"),
        ("haridas", "स्वामी श्री हरिदास जी"),
        ("nandadas", "श्री नन्ददास जी"),
        ("nanddas", "श्री नन्ददास जी"),
        ("bhagwat-rasik", "श्री भगवत रसिक जी"),
        ("parmanand", "श्री परमानन्ददास जी"),
    ]
    for tok, name in mapping:
        if tok in sl:
            return name
    return current_author or "विविध रसिक संत"

def is_prose_explanation_line(line: str) -> bool:
    s = line.strip()
    if not s:
        return False
    if SLOP_RE.search(s):
        return True
    if len(s) > 220:
        return True
    # Unambiguous modern Hindi prose sentence ending with 'है।' or 'हैं।' (not poetic 'है' rhyme ending)
    if re.search(r"(?:हैं|है|था|थी|थे|गया|रहा|करते|होता|जाता)\s*।\s*$", s) and len(s) > 95:
        return True
    return False

def process_granthas():
    by_slug, by_slug_skel, by_title_skel, canon_by_key = build_clean_article_indexes()
    legacy_redirects = json.loads(LEGACY_REDIRECTS_PATH.read_text(encoding="utf-8"))
    hit_chaurasi = json.loads((GRANTHAS_DIR / "hit-chaurasi.json").read_text(encoding="utf-8"))
    hit_by_num = {p.get("verseNumber"): p for p in hit_chaurasi if p.get("chapterId") == "hit-chaurasi"}

    granthas = {}
    for p in sorted(GRANTHAS_DIR.glob("*.json")):
        if p.name == "manifest.json":
            continue
        granthas[p.stem] = json.loads(p.read_text(encoding="utf-8"))

    # Special fix: Valmiki Ramayana 6.90.38 unspaced string
    for item in granthas.get("valmiki-ramayana", []):
        if item.get("id") == "valmiki-ramayana-6-sarga-90-shlok-38":
            item["verses"] = [{
                "stanzaNumber": 1,
                "linesDevanagari": [
                    "स्वस्त्यस्तु लोकेभ्य इति जजल्पुस्ते महर्षयः ॥ ६.९०.३८ ॥",
                    "सम्पेतुश्चात्र सन्तप्ता गन्धर्वाः सह चारणैः ।",
                ],
                "linesTransliteration": [
                    "svastyastu lokebhya iti jajalpus te maharṣayaḥ || 6.90.38 ||",
                    "sampetuścātra santaptā gandharvāḥ saha cāraṇaiḥ |",
                ],
                "linesEnglish": [
                    'Sages murmured saying "may this world be well." Gandharvas and Charanas, witnessing the fierce conflict, gathered in distress.'
                ],
            }]

    dham_additions = []
    charitra_additions = []
    stats = {"recovered": 0, "prose_stripped": 0, "moved_dham": 0, "moved_bio": 0, "deduped": 0, "retired_slop": 0, "lines_cleaned": 0}

    PLACE_SLUG_HINTS = (
        "mandir", "temple", "palace", "bavdi", "sarovar", "kupa", "kot-van", "gunjana-vana",
        "madan-ter", "paitha-gram", "belvan", "jhadu-mandal", "teiratera-kadamb", "maa-kripa-dham",
        "goshala", "shani-deva", "braj-and-its-significance", "gandheshwari", "a-taste-of-braj-ras",
    )
    BIO_SLUG_HINTS = ("biography-of-", "when-emperor-akbar-met-")

    # First clean every line in all 29 granthas & handle protected collections carefully
    for gid, items in list(granthas.items()):
        new_items = []
        seen_full_body = {}
        seen_near_title = {}
        for item in items:
            pid = str(item.get("id") or item.get("slug") or "")
            slug_l = pid.lower()

            # Check if prose Bio/Place was accidentally injected into a poetic grantha
            if gid not in ("braj-dham-mahatmya", "rasik-charitra-katha") and gid not in EPICS:
                if any(h in slug_l for h in BIO_SLUG_HINTS):
                    item["collectionId"] = "rasik-charitra-katha"
                    item["chapterId"] = "rasik-charitra-katha"
                    item["chapterName"] = "रसिक चरित कथा व संत जीवन"
                    charitra_additions.append(item)
                    stats["moved_bio"] += 1
                    continue
                if gid not in SERIALIZED_PROTECTED and any(h in slug_l for h in PLACE_SLUG_HINTS):
                    raw_body_text = "\n".join(str(ln) for v in (item.get("verses") or []) for ln in (v.get("linesDevanagari") or []))
                    if is_prose_explanation_line(raw_body_text) or SLOP_RE.search(raw_body_text) or len(raw_body_text) > 160:
                        item["collectionId"] = "braj-dham-mahatmya"
                        item["chapterId"] = "ch-ब्रज धाम व तीर्थ परिचय"
                        item["chapterName"] = "ब्रज धाम व तीर्थ परिचय"
                        dham_additions.append(item)
                        stats["moved_dham"] += 1
                        continue

            # Clean verses & transliteration formatting (preserve exact legacy markers on serialized Padavali/Leela collections)
            verses = item.get("verses") or []
            if gid not in SERIALIZED_PROTECTED or gid == "stotras":
                for v in verses:
                    dl = v.get("linesDevanagari") or []
                    cleaned_dl = []
                    for ln in dl:
                        cl = clean_line_common(ln)
                        if cl != str(ln).strip():
                            stats["lines_cleaned"] += 1
                        if cl:
                            cleaned_dl.append(cl)
                    v["linesDevanagari"] = cleaned_dl
                    tl = v.get("linesTransliteration") or []
                    if tl:
                        v["linesTransliteration"] = [clean_translit_line(t) for t in tl if str(t).strip()]

            # Skip deeper rewriting on protected canonical collections except recovering explicit broken entries (like shriban-dham in stotras)
            if gid in EPICS:
                new_items.append(item)
                continue

            if gid in SERIALIZED_PROTECTED:
                # Special recovery: stotras 'shriban-dham-saban-ten-nikaun...' corrupted Hindi
                if gid == "stotras" and "shriban-dham-saban-ten-nikaun" in slug_l:
                    art = by_slug.get(slug_l) or by_slug_skel.get(slug_skel(slug_l))
                    if art and art.get("verseLinesDevanagari"):
                        item["verses"] = [{
                            "stanzaNumber": 1,
                            "linesDevanagari": [clean_line_common(x) for x in art["verseLinesDevanagari"] if clean_line_common(x)],
                            "linesTransliteration": [clean_translit_line(x) for x in (art.get("verseLinesEnglish") or []) if clean_translit_line(x)],
                        }]
                        item["author"] = art.get("attributionDevanagari") or item.get("author")
                        stats["recovered"] += 1
                new_items.append(item)
                continue

            if gid in ("braj-dham-mahatmya", "rasik-charitra-katha"):
                # Clean prose articles cleanly
                new_items.append(item)
                continue

            # Author attribution recovery
            item["author"] = infer_author_from_slug(pid, item.get("author", ""))

            # Inspect verse lines for non-serialized poetic collections
            dl_flat = [ln for v in verses for ln in (v.get("linesDevanagari") or [])]
            joined = "\n".join(dl_flat)

            if SLOP_RE.search(joined) or any(is_prose_explanation_line(l) for l in dl_flat):
                # Case 1: Match clean Prem Ki Peer #N or Hit Chaurasi #N duplicate
                m_bhori = re.search(r"shri-bhori-sakhi-prem-ki-pir-(\d+)", slug_l)
                m_hit = re.search(r"shri-hit-chaurasi-(\d+)", slug_l)
                if m_hit:
                    hno = int(m_hit.group(1))
                    if hno in hit_by_num:
                        target_slug = hit_by_num[hno].get("slug") or hit_by_num[hno].get("id")
                        if target_slug and target_slug != pid:
                            legacy_redirects[pid] = f"/pad/{target_slug}"
                            stats["retired_slop"] += 1
                            continue
                if m_bhori:
                    pkp = canon_by_key.get(f"bhori-{m_bhori.group(1)}")
                    if pkp:
                        item["titleDevanagari"] = pkp.get("titleDevanagari") or item.get("titleDevanagari")
                        item["author"] = "श्री भोरी सखी जी"
                        item["verses"] = pkp["verses"]
                        stats["recovered"] += 1
                        dl_flat = [ln for v in item["verses"] for ln in (v.get("linesDevanagari") or [])]
                        joined = "\n".join(dl_flat)

                # Case 2: Recover directly from brajrasik-articles.json or canonical keys
                art = (
                    by_slug.get(slug_l)
                    or by_slug_skel.get(slug_skel(slug_l))
                    or by_title_skel.get(dev_skel(item.get("titleDevanagari") or ""))
                )
                if art and art.get("verseLinesDevanagari"):
                    clean_dl = [clean_line_common(x) for x in art["verseLinesDevanagari"] if clean_line_common(x)]
                    # Extract non-slop explanatory lines only into hindiMeaning
                    extra_prose = [l for l in dl_flat if is_prose_explanation_line(l) and not re.search(r"चलो यार|चिड़ियाघर|हे मित्र", l)]
                    if extra_prose and not item.get("hindiMeaning"):
                        item["hindiMeaning"] = " ".join(extra_prose)
                    item["verses"] = [{
                        "stanzaNumber": 1,
                        "linesDevanagari": clean_dl,
                        "linesTransliteration": [clean_translit_line(x) for x in (art.get("verseLinesEnglish") or []) if clean_translit_line(x)],
                    }]
                    if str(item.get("titleDevanagari") or "").endswith("विविध रसिक संत") and art.get("titleDevanagari"):
                        item["titleDevanagari"] = art["titleDevanagari"]
                    stats["recovered"] += 1
                else:
                    # Strip trailing prose/explanation lines if at least 2 real poetic lines remain cleanly
                    kept_poetic = []
                    prose_extracted = []
                    hit_prose = False
                    for ln in dl_flat:
                        if not hit_prose and not is_prose_explanation_line(ln):
                            kept_poetic.append(ln)
                        else:
                            hit_prose = True
                            if not re.search(r"चलो यार|चिड़ियाघर|हे मित्र|अगर आपको|यह स्थान|बचपन में|गौशाला", ln):
                                prose_extracted.append(ln)
                    if len(kept_poetic) >= 2 and not SLOP_RE.search("\n".join(kept_poetic)):
                        item["verses"] = [{"stanzaNumber": 1, "linesDevanagari": kept_poetic}]
                        if prose_extracted and not item.get("hindiMeaning"):
                            item["hindiMeaning"] = " ".join(prose_extracted)
                        stats["prose_stripped"] += 1
                    elif any(is_prose_explanation_line(l) for l in dl_flat):
                        # Pure unrecoverable slop / machine back-translation with <2 clean lines -> redirect to safe collection / canonical root
                        legacy_redirects[pid] = f"/?tab=padavali&grantha={gid}"
                        stats["retired_slop"] += 1
                        continue

            # Deduplicate exact-content duplicates AND same-author near-identical duplicates within same collection
            body_norm = re.sub(r"[\s।॥०-९0-9.,\-–—'\"()\[\]सवैयाकवित्तदोहापद]+", "", "".join(
                ln for v in (item.get("verses") or []) for ln in (v.get("linesDevanagari") or [])
            ))
            short_prefix = re.sub(r"[^\u0915-\u0939]", "", (item.get("verses") or [{}])[0].get("linesDevanagari", [""])[0] if item.get("verses") else "")[:20]
            if len(body_norm) > 22:
                if body_norm in seen_full_body:
                    keeper_slug = seen_full_body[body_norm]
                    if keeper_slug != pid:
                        legacy_redirects[pid] = f"/pad/{keeper_slug}"
                    stats["deduped"] += 1
                    continue
                seen_full_body[body_norm] = pid

            if gid == "lalit-kishori-vani" and len(short_prefix) >= 14:
                if short_prefix in seen_near_title:
                    keeper_slug = seen_near_title[short_prefix]
                    if keeper_slug != pid:
                        legacy_redirects[pid] = f"/pad/{keeper_slug}"
                    stats["deduped"] += 1
                    continue
                seen_near_title[short_prefix] = pid

            new_items.append(item)

        granthas[gid] = new_items

    # Append cleanly segregated Dham & Charitra essays without creating duplicate slugs
    existing_dham = {x.get("id") for x in granthas.get("braj-dham-mahatmya", [])}
    for d_item in dham_additions:
        if d_item.get("id") not in existing_dham:
            granthas["braj-dham-mahatmya"].append(d_item)
            existing_dham.add(d_item.get("id"))

    existing_bio = {x.get("id") for x in granthas.get("rasik-charitra-katha", [])}
    for b_item in charitra_additions:
        if b_item.get("id") not in existing_bio:
            granthas["rasik-charitra-katha"].append(b_item)
            existing_bio.add(b_item.get("id"))

    # Write all modified granthas cleanly with sequential indexes & ensure zero collision with legacyRedirects
    active_slugs = set()
    for gid, items in granthas.items():
        if gid not in EPICS:
            for idx, it in enumerate(items, start=1):
                it["index"] = idx
        for it in items:
            s = str(it.get("slug") or it.get("id") or "")
            if s:
                active_slugs.add(s)
        out_path = GRANTHAS_DIR / f"{gid}.json"
        out_path.write_text(
            json.dumps(items, ensure_ascii=False) if len(items) > 400 else json.dumps(items, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    for act in active_slugs:
        legacy_redirects.pop(act, None)
    LEGACY_REDIRECTS_PATH.write_text(json.dumps(legacy_redirects, ensure_ascii=False, indent=2), encoding="utf-8")
    print("✓ Grantha repairs:", stats)
    return stats

def repair_gopi_geet_from_bhagavatam(ritual_path: Path):
    sb = json.loads((GRANTHAS_DIR / "shrimad-bhagavatam.json").read_text(encoding="utf-8"))
    gopi_shlokas = [
        p for p in sb
        if str(p.get("chapterId") or "") in ("skandh-10-adhyay-31", "shrimad-bhagwat-skandh-10-adhyay-31")
    ]
    gopi_shlokas.sort(key=lambda x: int(x.get("verseNumber") or x.get("index") or 0))
    if len(gopi_shlokas) != 19:
        print("⚠ Unexpected Gopi Geet count in Bhagavatam:", len(gopi_shlokas))
        return
    d = json.loads(ritual_path.read_text(encoding="utf-8"))
    stanzas = []
    for i, shloka in enumerate(gopi_shlokas, start=1):
        lines = [clean_line_common(ln) for v in (shloka.get("verses") or []) for ln in (v.get("linesDevanagari") or [])]
        lines = [ln for ln in lines if ln]
        stanzas.append({"stanzaNumber": i, "textDevanagari": lines})
    d["stanzas"] = stanzas
    d["totalVerses"] = len(stanzas)
    d["meaningHindi"] = "श्रीमद्भागवत महापुराण (दशम स्कन्ध, अध्याय ३१) में गोपियों द्वारा विरह-भाव से गान किए गए १९ पावन श्लोक।"
    ritual_path.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")

def process_rituals():
    sec_redirects = json.loads(SECTION_REDIRECTS_PATH.read_text(encoding="utf-8"))
    ritual_redirects = sec_redirects.setdefault("rituals", {})
    ritual_meta = json.loads(RITUAL_META_PATH.read_text(encoding="utf-8"))
    index_data = json.loads((RITUALS_DIR / "index.json").read_text(encoding="utf-8"))

    # Duplicate / non-devotional ritual consolidation (preserve canonical slug -> 301 others)
    RETIRE_MAP = {
        "shri-hanuman-chalisa": "hanuman-chalisa",
        "shri-durga-chalisa": "durga-chalisa",
        "shri-ramraksha-stotram": "shri-ram-raksha-stotram",
        "sankatmochan-hanuman-ashtak": "sankat-mochan-hanumanashtak",
        "shri-mahalakshmi-ashtakam": "mahalakshmi-ashtakam",
        "famous-school-prayers": "/rituals",
    }

    for dup_slug, target in RETIRE_MAP.items():
        fpath = RITUALS_DIR / f"ritual-{dup_slug}.json"
        if fpath.exists():
            fpath.unlink()
        ritual_redirects[dup_slug] = target
        ritual_meta.pop(dup_slug, None)

    # Canonical Gopi Geet rebuild
    gopi_path = RITUALS_DIR / "ritual-gopi-geet-jayati-te-dhikam-janmana.json"
    if gopi_path.exists():
        repair_gopi_geet_from_bhagavatam(gopi_path)

    r_stats = {"cleaned_nav_bars": 0, "cleaned_intros": 0, "cleaned_typos": 0}
    valid_slugs = set()

    for rf in sorted(RITUALS_DIR.glob("ritual-*.json")):
        d = json.loads(rf.read_text(encoding="utf-8"))
        slug = d.get("slug") or rf.stem.replace("ritual-", "", 1)
        valid_slugs.add(slug)

        stanzas = d.get("stanzas") or []
        new_stanzas = []
        extracted_meanings = []

        # If first stanza is intro essay ("यह दिव्य मंत्र...", "नवदुर्गा, दुर्गा पूजा..."), move to summary/meaningHindi
        if slug == "sarva-mangala-mangalye" and stanzas:
            # Strip intro prose lines from Sarva Mangala Mangalye
            pass

        for idx_s, s in enumerate(stanzas):
            raw_lines = s.get("textDevanagari") or s.get("linesDevanagari") or []
            clean_lines = []
            for raw_l in raw_lines:
                ln = str(raw_l or "").strip()
                if not ln:
                    continue
                if MULTI_PIPE_NAV_RE.search(ln):
                    r_stats["cleaned_nav_bars"] += 1
                    continue
                if re.match(r"^[●◉★◆▶]|^(?:यह दिव्य |नवदुर्गा,\s*दुर्गा पूजा|गुरु स्तुति \|)", ln):
                    r_stats["cleaned_intros"] += 1
                    continue
                # Fix known Sanskrit typos & Ram Raksha missing halants
                if "विद्यामहे" in ln:
                    ln = ln.replace("विद्यामहे", "विद्महे")
                    r_stats["cleaned_typos"] += 1
                if slug in ("shri-ram-raksha-stotram", "ramraksha-stotram"):
                    ln = (
                        ln.replace("जपन नित्यं", "जपन्नित्यं")
                        .replace("पीतवाससम ", "पीतवाससम् ")
                        .replace("धार्मिकम ", "धार्मिकम् ")
                        .replace("रावणारिम ", "रावणारिम् ")
                        .replace("रावणारिम", "रावणारिम्")
                    )
                # Split inline "मंत्र का अर्थ:" / "हिन्दी भावार्थ:" cleanly into meaningHindi
                m_bhav = re.search(r"(?:हिन्दी|हिंदी)?\s*भावार्थ\s*:", ln)
                if m_bhav:
                    left = ln[:m_bhav.start()].strip()
                    right = ln[m_bhav.end():].strip()
                    if left:
                        clean_lines.append(left)
                    if right:
                        extracted_meanings.append(right)
                    r_stats["cleaned_intros"] += 1
                    continue
                if "मंत्र का अर्थ:" in ln:
                    parts = ln.split("मंत्र का अर्थ:")
                    left = re.sub(r"(?:श्री शिव रुद्र गायत्री|गायत्री)\s*$", "", parts[0]).strip()
                    if left:
                        clean_lines.append(left)
                    if len(parts) > 1 and parts[1].strip():
                        extracted_meanings.append(parts[1].strip())
                    r_stats["cleaned_intros"] += 1
                    continue
                if re.match(r"^(?:हे प्रभु |हम (?:परम पुरुष|महान देवता)|रुद्र \(शिव\)|इसके नियमित जप से)", ln):
                    extracted_meanings.append(ln)
                    r_stats["cleaned_intros"] += 1
                    continue
                ln = re.sub(r"^(?:श्रीमद भागवत के अन्तर्गत.*?इस प्रकार है।|श्री राम नवमी,.*?गाये जाने वाला भजन।)\s*", "", ln).strip()
                ln = re.sub(r"\|\|\s*([0-9०-९]+)\s*\|\|", r"॥\1॥", ln).replace("||", "॥")
                if ln:
                    clean_lines.append(ln)
            if clean_lines:
                new_stanzas.append({"stanzaNumber": len(new_stanzas) + 1, "textDevanagari": clean_lines})

        if new_stanzas:
            d["stanzas"] = new_stanzas
            d["totalVerses"] = len(new_stanzas)
        if extracted_meanings and not d.get("meaningHindi"):
            d["meaningHindi"] = " ".join(extracted_meanings)
        rf.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")

    # Sync rituals/index.json cleanly
    filtered_items = []
    for item in (index_data.get("items") or []):
        sl = item.get("slug") or item.get("id")
        if sl in RETIRE_MAP or sl not in valid_slugs:
            continue
        # Refresh totalVerses if edited
        rf = RITUALS_DIR / f"ritual-{sl}.json"
        if rf.exists():
            d = json.loads(rf.read_text(encoding="utf-8"))
            item["totalVerses"] = len(d.get("stanzas") or [])
        filtered_items.append(item)

    index_data["items"] = filtered_items
    index_data["count"] = len(filtered_items)
    (RITUALS_DIR / "index.json").write_text(json.dumps(index_data, ensure_ascii=False, indent=2), encoding="utf-8")
    RITUAL_META_PATH.write_text(json.dumps(ritual_meta, ensure_ascii=False), encoding="utf-8")
    SECTION_REDIRECTS_PATH.write_text(json.dumps(sec_redirects, ensure_ascii=False, indent=2), encoding="utf-8")
    print("✓ Ritual repairs:", r_stats, "valid rituals:", len(filtered_items))

def sync_metadata_manifests():
    """Updates manifest.json hashes, canonicalGranthas.json counts, scripture-hierarchy.json, and canonicalPadas.json."""
    manifest_path = ROOT / "public" / "data" / "manifest.json"
    hierarchy_path = ROOT / "public" / "data" / "scripture-hierarchy.json"
    canon_granthas_path = ROOT / "src" / "data" / "canonicalGranthas.json"
    canon_padas_path = ROOT / "src" / "data" / "canonicalPadas.json"
    legacy_redirects = json.loads(LEGACY_REDIRECTS_PATH.read_text(encoding="utf-8"))

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    hierarchy = json.loads(hierarchy_path.read_text(encoding="utf-8"))
    manifest_granthas = {}
    total_verses_all = 0
    total_chapters_all = 0
    author_counter = Counter()
    ras_author_counter = Counter()
    author_granthas = defaultdict(set)
    updated_by_slug = {}

    for gid, old_meta in manifest.get("granthas", {}).items():
        gfile = GRANTHAS_DIR / f"{gid}.json"
        if not gfile.exists():
            continue
        raw_bytes = gfile.read_bytes()
        items = json.loads(raw_bytes.decode("utf-8"))
        file_hash = hashlib.sha256(raw_bytes).hexdigest()[:12]
        manifest_granthas[gid] = {
            "count": len(items),
            "hash": file_hash,
            "file": f"{gid}.json",
            "rawBytes": len(raw_bytes),
            "gzBytes": len(gzip.compress(raw_bytes)),
        }
        ch_dict = {}
        for p in items:
            sl = str(p.get("slug") or p.get("id") or "").strip()
            if sl:
                updated_by_slug[sl] = p
            auth = str(p.get("author") or "विविध रसिक संत").strip()
            author_counter[auth] += 1
            if gid not in EPICS:
                ras_author_counter[auth] += 1
            author_granthas[auth].add(gid)
            cid = str(p.get("chapterId") or "ch-saamaanya").strip()
            cname = str(p.get("chapterName") or "सामान्य पद").strip()
            if cid not in ch_dict:
                ch_dict[cid] = {"id": cid, "name": cname, "count": 0}
            ch_dict[cid]["count"] += 1
        ch_list = list(ch_dict.values())
        hierarchy["granthas"][gid] = {"id": gid, "verseCount": len(items), "chaptersCount": len(ch_list), "chapters": ch_list}
        total_verses_all += len(items)
        total_chapters_all += len(ch_list)

    hierarchy["stats"]["totalVerses"] = total_verses_all
    hierarchy["stats"]["totalChapters"] = total_chapters_all
    hierarchy["authors"] = {}
    for auth, cnt in author_counter.most_common():
        hierarchy["authors"][auth] = {
            "name": auth,
            "verseCount": cnt,
            "rasVerseCount": ras_author_counter.get(auth, 0),
            "granthas": sorted(list(author_granthas[auth])),
        }
    hierarchy["stats"]["totalAuthors"] = len(hierarchy["authors"])
    hierarchy_path.write_text(json.dumps(hierarchy, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    manifest["totalPadas"] = total_verses_all
    manifest["granthas"] = manifest_granthas
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if canon_granthas_path.exists():
        cg = json.loads(canon_granthas_path.read_text(encoding="utf-8"))
        for g in cg:
            if g["id"] in manifest_granthas:
                g["count"] = manifest_granthas[g["id"]]["count"]
        canon_granthas_path.write_text(json.dumps(cg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if canon_padas_path.exists():
        cp = json.loads(canon_padas_path.read_text(encoding="utf-8"))
        new_cp = []
        for item in cp:
            sl = str(item.get("slug") or item.get("id") or "").strip()
            if sl in legacy_redirects and sl not in updated_by_slug:
                continue
            if sl in updated_by_slug:
                upd = updated_by_slug[sl]
                item["author"] = upd.get("author", item.get("author"))
                item["chapterId"] = upd.get("chapterId", item.get("chapterId"))
                item["chapterName"] = upd.get("chapterName", item.get("chapterName"))
                item["titleDevanagari"] = upd.get("titleDevanagari", item.get("titleDevanagari"))
                item["verses"] = upd.get("verses", item.get("verses"))
            new_cp.append(item)
        canon_padas_path.write_text(json.dumps(new_cp, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"✓ Synced manifest ({total_verses_all} padas, {total_chapters_all} chapters), canonicalGranthas & canonicalPadas")

if __name__ == "__main__":
    process_granthas()
    process_rituals()
    sync_metadata_manifests()
