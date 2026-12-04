#!/usr/bin/env python3
"""
Complete & Strict Serialization of Shri Radha Sudha Nidhi Ji (Shlokas 1..270)
Source of Truth: /Users/sakhi/code/RadhaKeliKunj/.../radhasudhanidhi/*.yaml
- Rebuilds complete serialized 1..270 shlokas with Sanskrit lines, authentic Roman IAST, and full Hindi व्याख्या.
- Integrates into public/data/granthas/hit-chaurasi.json (chapter: radha-sudha-nidhi) & public/data/canonical/radha-sudha-nidhi-270.json.
- Removes misfiled Harivansh Radha Sudha Nidhi entries from braj-dham-mahatmya.json / rasik-charitra-katha.json.
- Preserves 100% SEO link equity by adding all 106 legacy/scraped slugs into src/data/legacySlugRedirects.json -> radha-sudha-nidhi-shloka-{N} (strictly 1-hop).
- Synchronizes canonicalPadas.json, canonicalGranthas.json, scripture-hierarchy.json, and public/data/manifest.json.
"""

import hashlib
import gzip
import json
import os
import re
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RKK_DIR = '/Users/sakhi/code/RadhaKeliKunj/Radha_Keli_Kunj_Extracted_Content/assets/flutter_assets/assets/radhasudhanidhi'

AUTHOR = 'श्री हित हरिवंश महाप्रभु'
CHAPTER_ID = 'radha-sudha-nidhi'
CHAPTER_NAME = 'श्री राधा सुधा निधि (२७० श्लोक)'

# Verified direct lookup overrides for old scraped variants with spelling typos
MANUAL_SLUG_TO_SHLOKA = {
    'yasyah-kadapi-vasanancalakhelanottha-dhanyta-dhanya-pavanena-krtarthamam-yogindradurgamagatir-madhusudano-pi-tasya-namo-stu-vrsabhanubhuvo-dise-pi-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-1': 1,
    'hit-harivansh-mahaprabhu-radha-sudha-nidhi': 2,
    'tannah-pratikshan-chamatkrit-charuleela-shri-hit-harivansh-mahaprabhu-shri-radha-sudha-nidhi-6': 6,
    'vrindavaneshwari-tavev-padarvindam-premamritaika-makaranda-rasaugha-purnam-hrdy-arpitam-madhu-pateh-smara-taoan-ugram-nirvapayet-pram-sitalam-asrayami-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-12': 12,
    'vaidagdhya-sindhu-anuragarasaikasindhu-vatsalyasindhu-atisandrakripaikasindhu-lavanyasindhu-amrtacchavirupasindhu-shriradhika-sphurati-me-hrdi-kelisindhuh-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-17': 17,
    'nija-praneshshvaryar-dayani-yeymiti-mam-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-55': 55,
    'karmani-shruti-bodhitani-nitaram-kurvantu-kurvantu-ma-gudhasi-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-82': 82,
    'duradapasya-svajanan-sukhamarthakotim-sarvesu-sadhanavaresu-ciram-nirasha-varsantameva-sahaj-adbhuta-saukhya-dharam-zriradhikacaranarenumaham-smarami-his-holiness-shri-hita-harivansh-mahaprabhu-shri-radha-ras-sudha-nidhi-32': 32,
    'yeshan-preksha-vitarati-gadanuragan-megshyamo-shri-radha-sudha-nidhi-164': 164,
    'karam-te-patrali-kimapi-kuchyo-katurmuchitam-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-105': 105,
    'kivam-vaikunth-lakshmyaapyahah-quote-radha-sudha-nidhi': 41,
    'radhakaravacitapallavavallarike-radhapadankavilasanmadhurasthalike-radhayasomukharamattakhagavahke-radhaviharavipine-ramatam-mano-me-shri-hita-harivansh-mahaprabhu-radha-sudha-nidhi-14': 140,
    'venu-kranni-patita-skhalitam-shikhandam-brashtam-peetvasnam-vrajraaj-suno-yasya-kataksha-sharpaat-vimurchitasya-tam-radhika-paricharami-kada-rasen-murali-avtar-shri-hita-harivansh-mahaprabhu-radha-sudha-nidhi-38': 38,
    'radheti-me-jivanam-hit-harivansh-mahaprabhu-radha-sudha-nidhi-96': 96,
    'aho-temi-kunjaastadanupam-raasasthalamidam-shri-hit-harivansh-mahaprabhu-shri-radha-sudha-nidhi-209': 209,
    'kada-madhur-sarika-svras-padymadhyapaya-shri-hit-harivansh-mahaprabhu-radha-sudha-nidhi-221': 221,
    'unmilan-mukut-chata-parilasad-dik-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-120': 120,
}

MISFILED_CLEANUPS = {
    'braj-dham-mahatmya': {
        'sanketakunjam-anu-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-22': 22,
        'manjuswabhav-madhikalplata-nikunj-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-27': 27,
        'kalindi-tat-kunj-mandirgato-shri-radha-sudha-nidhi-95': 95,
        'vrindaranya-nikunjseemsu-sada-swaang-ran-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-128': 128,
    },
    'rasik-charitra-katha': {
        'uchisthamrit-bhuktvaiv-charitam-shravanamstvaiv-smran-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-240': 240,
        'yad-govindakathasudharasahrade-shri-hita-harivansh-mahaprabhu-shri-radha-sudha-nidhi-114': 114,
    },
}


def skel(s: str) -> str:
    s = re.sub(r'[^\u0915-\u0939]', '', s or '')
    for a, b in [('व', 'ब'), ('श', 'स'), ('ष', 'स'), ('न', ''), ('म', ''), ('ण', '')]:
        s = s.replace(a, b)
    return s


def clean_opening_title(line: str) -> str:
    s = re.sub(r'^[“"\'\s]+|[”"\'\s,;|।॥\-–—]+$', '', line or '').strip()
    words = s.split()
    if len(words) > 6:
        s = ' '.join(words[:6])
    return re.sub(r'[,\-–—।॥]+$', '', s).strip()


def resolve_shloka_num(pad: dict, skel_map: dict) -> int:
    slug = (pad.get('slug') or pad.get('id') or '').strip()
    if slug in MANUAL_SLUG_TO_SHLOKA:
        return MANUAL_SLUG_TO_SHLOKA[slug]

    txt = ' '.join(
        line
        for v in pad.get('verses', [])
        for line in v.get('linesDevanagari', [])
    )
    s = skel(txt)
    candidates = [
        n for n, ref_s in skel_map.items()
        if (s and s[:12] in ref_s) or (len(s) > 12 and s[-12:] in ref_s)
    ]
    if len(candidates) == 1:
        return candidates[0]

    # Check numeric suffix hint in slug
    m_num = re.search(r'-(\d{1,3})$', slug)
    if m_num:
        hint = int(m_num.group(1))
        if 1 <= hint <= 270:
            if not candidates or hint in candidates:
                return hint

    # Fallback: title skeleton
    ts = skel(pad.get('titleDevanagari', '').split(' - ')[0])
    if ts:
        title_cands = [n for n, ref_s in skel_map.items() if ts[:10] in ref_s]
        if title_cands:
            return title_cands[0]

    raise RuntimeError(f'Unable to resolve canonical Radha Sudha Nidhi shloka for old slug: {slug}')


def sha12(raw_bytes: bytes) -> str:
    return hashlib.sha256(raw_bytes).hexdigest()[:12]


def run():
    with open(os.path.join(RKK_DIR, 'radhasudhanidhi.yaml'), encoding='utf-8') as f:
        hi_yaml = yaml.safe_load(f)
    with open(os.path.join(RKK_DIR, 'radhasudhanidhi_english.yaml'), encoding='utf-8') as f:
        en_yaml = yaml.safe_load(f)
    with open(os.path.join(RKK_DIR, 'radhasudhanidhi_before.yaml'), encoding='utf-8') as f:
        before_yaml = yaml.safe_load(f)

    assert len(hi_yaml) == 270 and len(en_yaml) == 270, f'Expected 270 shlokas, got hi={len(hi_yaml)} en={len(en_yaml)}'

    before_text = ''
    if before_yaml and isinstance(before_yaml, list):
        before_lines = [l.strip() for l in (before_yaml[0].get('verseText') or '').splitlines() if l.strip()]
        if before_lines:
            before_text = 'मंगलाचरण वन्दना: ' + ' '.join(before_lines)

    # 1. Build authoritative 1..270 serialized dataset
    serialized_270_hc = []
    serialized_270_canon = []
    skel_map = {}

    for idx in range(1, 271):
        raw_hi = (hi_yaml[idx - 1].get('verseText') or '').strip()
        parts = raw_hi.split('व्याख्या', 1)
        skt_lines = [l.strip() for l in parts[0].splitlines() if l.strip()]
        vyakhya = re.sub(r'\n{3,}', '\n\n', parts[1].strip()) if len(parts) > 1 else ''
        vyakhya = re.sub(r'\s+', ' ', vyakhya).strip() if idx < 270 else re.sub(r'[ \t]+', ' ', vyakhya).strip()

        if idx == 1 and before_text:
            vyakhya = f'{vyakhya}\n\n({before_text})'

        raw_en_lines = [l.strip() for l in (en_yaml[idx - 1].get('verseText') or '').splitlines() if l.strip()]
        en_lines = raw_en_lines[:len(skt_lines)] if len(raw_en_lines) >= len(skt_lines) else raw_en_lines

        slug = f'radha-sudha-nidhi-shloka-{idx}'
        opening = clean_opening_title(skt_lines[0] if skt_lines else f'श्लोक {idx}')
        title_dev = f'{opening} - {AUTHOR}, श्री राधा सुधा निधि (श्लोक {idx})'
        title_eng = f'Shri Radha Sudha Nidhi Shloka {idx} — Shri Hita Harivansh Mahaprabhu'
        skel_map[idx] = skel(' '.join(skt_lines))

        verse_obj = {
            'stanzaNumber': 1,
            'linesDevanagari': skt_lines,
        }
        if en_lines:
            verse_obj['linesTransliteration'] = en_lines

        common_fields = {
            'id': slug,
            'index': 113 + idx,
            'verseNumber': idx,
            'titleDevanagari': title_dev,
            'titleEnglish': title_eng,
            'author': AUTHOR,
            'rag': 'संस्कृत स्तोत्र',
            'slug': slug,
            'chapterId': CHAPTER_ID,
            'chapterName': CHAPTER_NAME,
            'verses': [verse_obj],
            'purport': vyakhya,
        }

        serialized_270_hc.append({**common_fields, 'collectionId': 'hit-chaurasi'})
        serialized_270_canon.append({**common_fields, 'collectionId': 'radha-sudha-nidhi-270', 'index': idx})

    # 2. Load existing hit-chaurasi.json and reconstruct all 4 chapters cleanly
    hc_path = os.path.join(ROOT, 'public/data/granthas/hit-chaurasi.json')
    with open(hc_path, encoding='utf-8') as f:
        existing_hc = json.load(f)

    clean_84 = [p for p in existing_hc if p.get('chapterId') == 'hit-chaurasi']
    sphut = [p for p in existing_hc if p.get('chapterId') == 'sphut-vani']
    old_rsn = [p for p in existing_hc if p.get('chapterId') == 'radha-sudha-nidhi']
    anubandh = [p for p in existing_hc if p.get('chapterId') in ('rasik-anubandh', 'ch-hit-chaurasi')]

    for idx, p in enumerate(clean_84, 1):
        p['collectionId'] = 'hit-chaurasi'
        p['chapterId'] = 'hit-chaurasi'
        p['chapterName'] = 'श्री हित चौरासी'
        p['index'] = idx
        p['verseNumber'] = idx

    for idx, p in enumerate(sphut, 1):
        p['collectionId'] = 'hit-chaurasi'
        p['chapterId'] = 'sphut-vani'
        p['chapterName'] = 'श्री हित स्फुट वाणी'
        p['index'] = len(clean_84) + idx
        p['verseNumber'] = idx

    for idx, p in enumerate(anubandh, 1):
        p['collectionId'] = 'hit-chaurasi'
        p['chapterId'] = 'rasik-anubandh'
        p['chapterName'] = 'रसिक वाणी अनुबन्ध व टीका'
        p['index'] = len(clean_84) + len(sphut) + 270 + idx
        p['verseNumber'] = idx

    # Build redirect map for all 100 old slugs + 6 misfiled slugs -> clean canonical 1..270 slugs
    slug_redirects = {}
    for p in old_rsn:
        old_slug = (p.get('slug') or p.get('id') or '').strip()
        target_num = resolve_shloka_num(p, skel_map)
        target_slug = f'radha-sudha-nidhi-shloka-{target_num}'
        if old_slug and old_slug != target_slug:
            slug_redirects[old_slug] = target_slug

    for _, mapping in MISFILED_CLEANUPS.items():
        for old_slug, target_num in mapping.items():
            slug_redirects[old_slug] = f'radha-sudha-nidhi-shloka-{target_num}'

    final_hc = clean_84 + sphut + serialized_270_hc + anubandh
    with open(hc_path, 'w', encoding='utf-8') as f:
        json.dump(final_hc, f, ensure_ascii=False, indent=2)

    canon_270_path = os.path.join(ROOT, 'public/data/canonical/radha-sudha-nidhi-270.json')
    with open(canon_270_path, 'w', encoding='utf-8') as f:
        json.dump(serialized_270_canon, f, ensure_ascii=False, indent=2)

    # 3. Clean misfiled Harivansh Radha Sudha Nidhi entries out of braj-dham-mahatmya & rasik-charitra-katha
    removed_misfits = set()
    updated_counts = {'hit-chaurasi': len(final_hc)}
    for gid, mapping in MISFILED_CLEANUPS.items():
        g_path = os.path.join(ROOT, f'public/data/granthas/{gid}.json')
        if os.path.exists(g_path):
            with open(g_path, encoding='utf-8') as f:
                items = json.load(f)
            bad_ids = set(mapping.keys())
            cleaned = [x for x in items if (x.get('slug') or x.get('id')) not in bad_ids]
            removed_misfits.update(bad_ids)
            updated_counts[gid] = len(cleaned)
            with open(g_path, 'w', encoding='utf-8') as f:
                json.dump(cleaned, f, ensure_ascii=False, indent=2)

    # 4. Update legacySlugRedirects.json (strict 1-hop)
    leg_path = os.path.join(ROOT, 'src/data/legacySlugRedirects.json')
    with open(leg_path, encoding='utf-8') as f:
        leg = json.load(f)

    # Ensure no target canonical slug exists as a legacy source key, and re-point chained targets
    canonical_rsn_slugs = {f'radha-sudha-nidhi-shloka-{n}' for n in range(1, 271)}
    for k in list(leg.keys()):
        if k in canonical_rsn_slugs:
            del leg[k]
        elif leg[k] in slug_redirects:
            leg[k] = slug_redirects[leg[k]]

    for k, v in slug_redirects.items():
        if k not in canonical_rsn_slugs:
            leg[k] = v

    with open(leg_path, 'w', encoding='utf-8') as f:
        json.dump(leg, f, ensure_ascii=False)

    # 5. Update src/data/canonicalPadas.json
    cp_path = os.path.join(ROOT, 'src/data/canonicalPadas.json')
    with open(cp_path, encoding='utf-8') as f:
        cp = json.load(f)

    new_hc_ids = {p['id'] for p in final_hc}
    filtered_cp = [
        p for p in cp
        if p.get('collectionId') != 'hit-chaurasi'
        and (p.get('slug') or p.get('id')) not in removed_misfits
        and p.get('id') not in new_hc_ids
    ]
    filtered_cp.extend(final_hc)
    with open(cp_path, 'w', encoding='utf-8') as f:
        json.dump(filtered_cp, f, ensure_ascii=False)

    # 6. Update src/data/canonicalGranthas.json
    cg_path = os.path.join(ROOT, 'src/data/canonicalGranthas.json')
    with open(cg_path, encoding='utf-8') as f:
        cg = json.load(f)
    for g in cg:
        gid = g.get('id')
        if gid == 'hit-chaurasi':
            g['count'] = len(final_hc)
            g['description'] = 'निकुंज नित्य विहार एवं अनन्य प्रेम रस का परम पावन ग्रन्थ (८४ पद, २९ स्फुट वाणी, रसिक अनुबन्ध एवं सम्पूर्ण २७० श्लोकी श्री राधा सुधा निधि)।'
        elif gid in updated_counts:
            g['count'] = updated_counts[gid]
    with open(cg_path, 'w', encoding='utf-8') as f:
        json.dump(cg, f, ensure_ascii=False, indent=2)

    # 7. Update public/data/scripture-hierarchy.json
    sh_path = os.path.join(ROOT, 'public/data/scripture-hierarchy.json')
    if os.path.exists(sh_path):
        with open(sh_path, encoding='utf-8') as f:
            sh = json.load(f)
        sh['granthas']['hit-chaurasi'] = {
            'id': 'hit-chaurasi',
            'verseCount': len(final_hc),
            'chaptersCount': 4,
            'chapters': [
                {
                    'id': 'hit-chaurasi',
                    'name': 'श्री हित चौरासी',
                    'verseCount': len(clean_84),
                    'firstPadId': clean_84[0]['id'],
                    'firstPadSlug': clean_84[0]['slug'],
                },
                {
                    'id': 'sphut-vani',
                    'name': 'श्री हित स्फुट वाणी',
                    'verseCount': len(sphut),
                    'firstPadId': sphut[0]['id'],
                    'firstPadSlug': sphut[0]['slug'],
                },
                {
                    'id': CHAPTER_ID,
                    'name': 'श्री राधा सुधा निधि (२७० श्लोक)',
                    'verseCount': len(serialized_270_hc),
                    'firstPadId': serialized_270_hc[0]['id'],
                    'firstPadSlug': serialized_270_hc[0]['slug'],
                },
                {
                    'id': 'rasik-anubandh',
                    'name': 'रसिक वाणी अनुबन्ध व टीका',
                    'verseCount': len(anubandh),
                    'firstPadId': anubandh[0]['id'],
                    'firstPadSlug': anubandh[0]['slug'],
                },
            ],
        }
        with open(sh_path, 'w', encoding='utf-8') as f:
            json.dump(sh, f, ensure_ascii=False, indent=2)

    # 8. Update public/data/manifest.json hashes & counts
    mf_path = os.path.join(ROOT, 'public/data/manifest.json')
    if os.path.exists(mf_path):
        with open(mf_path, encoding='utf-8') as f:
            mf = json.load(f)
        for gid, cnt in updated_counts.items():
            gfile = os.path.join(ROOT, f'public/data/granthas/{gid}.json')
            raw = open(gfile, 'rb').read()
            gz = gzip.compress(raw)
            mf.setdefault('granthas', {})[gid] = {
                'count': cnt,
                'hash': sha12(raw),
                'file': f'{gid}.json',
                'rawBytes': len(raw),
                'gzBytes': len(gz),
            }
        mf['totalPadas'] = sum(v.get('count', 0) for v in mf.get('granthas', {}).values())
        with open(mf_path, 'w', encoding='utf-8') as f:
            json.dump(mf, f, ensure_ascii=False, indent=2)

    print(
        f'✅ Serialized Shri Radha Sudha Nidhi Ji 1..{len(serialized_270_hc)} cleanly!\n'
        f'   hit-chaurasi.json: {len(final_hc)} total ({len(clean_84)} + {len(sphut)} + {len(serialized_270_hc)} + {len(anubandh)})\n'
        f'   1-hop SEO redirects mapped: {len(slug_redirects)}\n'
        f'   Canonical padas total: {len(filtered_cp)}'
    )


if __name__ == '__main__':
    run()
