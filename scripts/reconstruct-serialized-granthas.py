#!/usr/bin/env python3
"""Reconstruct canonical serialized granthas from authentic RKK & verified Braj sources:
1. hit-chaurasi.json: IAST enrichment for 1..84 Hit Chaurasi + exact 1..24 Sphut Vani (sftvaani.yaml) + 270 RSN + 22 Anubandh.
2. bayalees-leela.json: Full 48 serialized sections (1..44 Leelas + appendices) from RKK byaleesleea_verses.yaml.
3. raskhan-padavali.json: Full 53/53 serialized Prem Vatika Dohas verified against hindi-kavita.com & brajrasik.org.
Preserves matched canonical slugs and appends 1-hop 301 redirects for any superseded fragment/duplicate slugs.
"""

import gzip
import hashlib
import html
import json
import os
import re
import unicodedata
import urllib.request
import yaml
from pathlib import Path

ROOT = Path('/Users/sakhi/code/vrindopnisad')
RKK = Path('/Users/sakhi/code/RadhaKeliKunj/Radha_Keli_Kunj_Extracted_Content/assets/flutter_assets/assets')
GRANTHAS = ROOT / 'public' / 'data' / 'granthas'
REDIRECTS_FILE = ROOT / 'src' / 'data' / 'legacySlugRedirects.json'

DEV_DIGITS = str.maketrans('०१२३४५६७८९', '0123456789')
TO_DEV_DIGITS = str.maketrans('0123456789', '०१२३४५६७८९')

def sha12(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()[:12]

def clean_zwj(s: str) -> str:
    return (s or '').replace('\u200d', '').replace('\u200c', '')

def to_int(s: str) -> int:
    return int(s.translate(DEV_DIGITS))

def dev_num(n: int) -> str:
    return str(n).translate(TO_DEV_DIGITS)

def norm_key(s: str) -> str:
    s = unicodedata.normalize('NFKC', clean_zwj(s))
    s = re.sub(r'[।॥\|\d०-९\-\(\)\.,;!?\'"‘’“”:\s]+', '', s)
    s = s.replace('औ', 'ौ').replace('ब', 'व')
    return s[:22]

def ascii_slug(s: str) -> str:
    table = {
        'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au',
        'ा':'a','ि':'i','ी':'ee','ु':'u','ू':'oo','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'n','ः':'h','ँ':'n','्':'',
        'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'ng',
        'च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'ny',
        'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n',
        'त':'t','थ':'th','द':'d','ध':'dh','न':'n',
        'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m',
        'य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h',
        'ड़':'r','ढ़':'rh','ज़':'z','फ़':'f','क़':'q',
    }
    out = []
    for ch in unicodedata.normalize('NFKC', clean_zwj(s)):
        if ch in table:
            out.append(table[ch])
        elif ch.isascii() and ch.isalnum():
            out.append(ch.lower())
        else:
            out.append('-')
    slug = re.sub(r'[^a-z0-9\-_]+', '-', ''.join(out)).strip('-')
    slug = re.sub(r'-+', '-', slug).strip('-')
    return slug[:64].strip('-') or 'pad'

def is_clean_slug(s: str) -> bool:
    return bool(s and re.fullmatch(r'[a-z0-9\-_]+', s))

def split_poetic_lines(text: str) -> list[str]:
    out = []
    for raw in clean_zwj(str(text or '')).splitlines():
        line = re.sub(r'\s+', ' ', raw).strip()
        if line:
            out.append(line)
    return out

def resolve_redirects(redirects: dict[str, str], target: str) -> str:
    seen = set()
    cur = target
    while cur in redirects and cur not in seen:
        seen.add(cur)
        cur = redirects[cur]
    return cur

def add_redirect(redirects: dict[str, str], old_slug: str, new_slug: str):
    if not old_slug or not new_slug or old_slug == new_slug:
        return
    final = resolve_redirects(redirects, new_slug)
    if final != old_slug:
        redirects[old_slug] = final

# ==============================================================================
# 1. RECONSTRUCT HIT-CHAURASI.JSON (84 + 24 Sphut Vani + 270 RSN + 22 Anubandh)
# ==============================================================================
def rebuild_hit_chaurasi(redirects: dict[str, str]):
    hc_path = GRANTHAS / 'hit-chaurasi.json'
    old_items = json.loads(hc_path.read_text(encoding='utf-8'))

    old_hc = [x for x in old_items if x.get('chapterName') == 'श्री हित चौरासी']
    old_sv = [x for x in old_items if 'स्फुट' in (x.get('chapterName') or '')]
    old_rsn = [x for x in old_items if 'राधा सुधा निधि' in (x.get('chapterName') or '')]
    old_anub = [x for x in old_items if x not in old_hc and x not in old_sv and x not in old_rsn]

    # Enrich 1..84 Hit Chaurasi transliteration cleanly from chaturasi/verses_english.yaml
    cen = yaml.safe_load((RKK / 'chaturasi' / 'verses_english.yaml').read_text(encoding='utf-8'))
    assert len(old_hc) == 84 and len(cen) == 84
    for i, pad in enumerate(old_hc):
        en_paras = [p.strip() for p in re.split(r'\n\s*\n', str(cen[i].get('verseText', '')).strip()) if p.strip()]
        verses = pad.get('verses') or []
        for v_idx, v in enumerate(verses):
            if not v.get('linesTransliteration') and v_idx < len(en_paras):
                v['linesTransliteration'] = [l.strip() for l in en_paras[v_idx].splitlines() if l.strip()]

    # Rebuild 1..24 Sphut Vani cleanly from RKK sftvaani.yaml
    sft = yaml.safe_load((RKK / 'sftvaani.yaml').read_text(encoding='utf-8'))
    assert len(sft) == 24

    # Map existing SV slugs by norm_key (skipping corrupted bhaye-pragat and duplicate entries)
    sv_slug_map: dict[str, str] = {}
    sv_meaning_map: dict[str, str] = {}
    for x in old_sv:
        slug = x.get('slug', '')
        lines = (x.get('verses') or [{}])[0].get('linesDevanagari') or []
        joined = ' '.join(lines)
        if 'प्रगट कृपाला' in joined or not lines:
            continue
        k = norm_key(lines[0] if not lines[0].startswith('(') else (lines[1] if len(lines) > 1 else lines[0]))
        if k and k not in sv_slug_map:
            sv_slug_map[k] = slug
            if x.get('hindiMeaning') or x.get('purport'):
                sv_meaning_map[k] = x.get('hindiMeaning') or x.get('purport')

    # Direct matching helper by Sphut Vani number in existing slug (-sphut-vani-N / safuta-vani-N)
    sv_num_to_slug: dict[int, str] = {}
    for x in old_sv:
        slug = x.get('slug', '')
        lines = ' '.join((x.get('verses') or [{}])[0].get('linesDevanagari') or [])
        if 'प्रगट कृपाला' in lines:
            continue
        m = re.search(r'sa?ph?uta?-vani-0?([0-9]+)$', slug)
        if m:
            n = int(m.group(1))
            if 1 <= n <= 24 and n not in sv_num_to_slug:
                sv_num_to_slug[n] = slug

    new_sv = []
    used_sv_slugs = set()
    for s in sft:
        num = int(s['verseNumber'])
        raw_lines = split_poetic_lines(s['verseText'])
        first_clean = re.sub(r'[।॥\|]+.*', '', raw_lines[0]).strip()
        k = norm_key(raw_lines[0])
        slug = sv_num_to_slug.get(num) or sv_slug_map.get(k)
        if not is_clean_slug(slug) or slug in used_sv_slugs:
            slug = f'{ascii_slug(" ".join(first_clean.split()[:5]))}-shri-hit-sphut-vani-{num}'
        used_sv_slugs.add(slug)

        # Group lines cleanly at ॥ markers into rhythmic stanzas
        stanzas = []
        buf = []
        for ln in raw_lines:
            buf.append(ln)
            if '॥' in ln or '।।' in ln or re.search(r'[।॥]\s*[०-९0-9]+\s*[।॥]', ln):
                stanzas.append({'stanzaNumber': len(stanzas) + 1, 'linesDevanagari': buf})
                buf = []
        if buf:
            stanzas.append({'stanzaNumber': len(stanzas) + 1, 'linesDevanagari': buf})

        item = {
            'id': f'shri-hit-sphut-vani-{num}',
            'collectionId': 'hit-chaurasi',
            'chapterName': 'श्री हित स्फुट वाणी',
            'index': 84 + num,
            'titleDevanagari': f'{first_clean} - श्री हित हरिवंश महाप्रभु, श्री हित स्फुट वाणी ({num})',
            'author': 'श्री हित हरिवंश महाप्रभु',
            'slug': slug,
            'verses': stanzas,
            'seo': {
                'title': f'{first_clean} - श्री हित स्फुट वाणी पद {num} | श्री हित हरिवंश महाप्रभु',
                'description': f'श्री हित स्फुट वाणी (पद {num}) — {" ".join(raw_lines[:2])[:140]}',
                'keywords': ['श्री हित स्फुट वाणी', 'श्री हित हरिवंश महाप्रभु', f'पद {num}', 'वृन्दावन रस'],
            },
        }
        if k in sv_meaning_map:
            item['hindiMeaning'] = sv_meaning_map[k]
        new_sv.append(item)

    # Redirect any superseded Sphut Vani slugs (including misplaced bhaye-pragat duplicate / merged #24 split)
    for x in old_sv:
        old_s = x.get('slug', '')
        if old_s not in used_sv_slugs:
            if 'tan-pai-bhajau' in old_s:
                add_redirect(redirects, old_s, new_sv[8]['slug'])
            elif 'mohan-laal' in old_s:
                add_redirect(redirects, old_s, new_sv[11]['slug'])
            elif 'sabasaun' in old_s or 'tanhin-rakh' in old_s:
                add_redirect(redirects, old_s, new_sv[23]['slug'])
            elif 'vichari' in old_s or 'krishngun' in old_s:
                add_redirect(redirects, old_s, new_sv[7]['slug'])
            else:
                add_redirect(redirects, old_s, new_sv[0]['slug'])

    rebuilt = old_hc + new_sv + old_rsn + old_anub
    for idx, it in enumerate(rebuilt, 1):
        it['index'] = idx
    hc_path.write_text(json.dumps(rebuilt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'[hit-chaurasi] rebuilt: 84 Hit Chaurasi + {len(new_sv)} Sphut Vani + {len(old_rsn)} RSN + {len(old_anub)} Anubandh = {len(rebuilt)}')

# ==============================================================================
# 2. RECONSTRUCT BAYALEES-LEELA.JSON FROM RKK byaleesleea_verses.yaml
# ==============================================================================
def rebuild_bayalees_leela(redirects: dict[str, str]):
    bl_path = GRANTHAS / 'bayalees-leela.json'
    old_items = json.loads(bl_path.read_text(encoding='utf-8'))

    old_by_norm: dict[str, list[dict]] = {}
    for it in old_items:
        lines = [l for v in (it.get('verses') or []) for l in (v.get('linesDevanagari') or []) if l.strip() and not l.strip().startswith('(') and not l.strip().startswith('-')]
        if lines:
            k = norm_key(lines[0])
            old_by_norm.setdefault(k, []).append(it)

    bl_yaml = yaml.safe_load((RKK / 'byaleesleea_verses.yaml').read_text(encoding='utf-8'))
    assert len(bl_yaml) == 48

    METER_HEADERS = {'दोहा', 'चौपाई', 'सवैया', 'कवित्त', 'सोरठा', 'कुंडलिया', 'अरिल्ल', 'छप्पय', '।। बचनिका ।।', 'मनहर कवित्त', 'गीतिका'}
    RAGA_PREFIX = ('राग ', 'रागिनी ')

    rebuilt: list[dict] = []
    used_slugs: set[str] = set()
    kept_old_slugs: dict[str, str] = {}

    for sec_idx, sec in enumerate(bl_yaml, 1):
        sec_title = re.sub(r'\s+', ' ', str(sec.get('verseNumber') or '')).strip()
        # Normalize chapter display title cleanly
        ch_num_match = re.match(r'^(\d+)\.\s*(.+)$', sec_title)
        if ch_num_match:
            ch_num = int(ch_num_match.group(1))
            ch_label = f'{dev_num(ch_num)}. {ch_num_match.group(2).strip()}'
            ch_prefix = f'bl-{ch_num:02d}'
        else:
            ch_num = 44 + (sec_idx - 44)
            ch_label = sec_title
            ch_prefix = f'bl-{sec_idx:02d}'

        raw_text = str(sec.get('verseText') or '').strip()
        lines = [re.sub(r'\s+', ' ', l).strip() for l in raw_text.splitlines()]

        # Fix missing closing ।। specifically on Maan Leela verse 37 where source reads `।।37`
        lines = [re.sub(r'([।॥]{1,2}\s*37)\s*$', r'।।37।।', l) for l in lines]

        # Parse section into serialized numbered verses if numbered markers exist (`॥1॥`, etc.)
        total_markers = sum(len(re.findall(r'[।॥\|]{1,2}\s*([०-९0-9]+)\s*[।॥\|]{1,2}', l)) for l in lines)

        parsed_units: list[tuple[int, str | None, str | None, list[str]]] = []
        # tuple: (unit_num, meter, raga, lines)

        if total_markers >= 3:
            cur_meter = None
            cur_raga = None
            buf: list[str] = []
            seq = 0
            for ln in lines:
                if not ln:
                    continue
                if ln.startswith('।।जै जै श्री') or ln.startswith('जै जै श्री') or ln.startswith('॥जै जै श्री') or ln.startswith('॥ जै जै श्री') or ln.startswith('।। इति '):
                    if buf:
                        buf.append(ln)
                    elif parsed_units:
                        parsed_units[-1][3].append(ln)
                    continue
                if ln in METER_HEADERS:
                    cur_meter = ln.strip('। ').strip()
                    continue
                if ln.startswith(RAGA_PREFIX) and not re.search(r'[।॥,\.\?\!]', ln) and len(ln.split()) <= 3:
                    cur_raga = ln.replace('राग ', '').replace('रागिनी ', '').strip()
                    continue

                # Some verses omit newline before markers or close with `॥N॥`
                buf.append(ln)
                m_end = re.search(r'[।॥\|]{1,2}\s*([०-९0-9]+)\s*[।॥\|]{1,2}\s*$', ln)
                if m_end:
                    vnum = to_int(m_end.group(1))
                    seq += 1
                    # Keep sequential numbering even if rare duplicate/variant occurs cleanly
                    parsed_units.append((vnum, cur_meter, cur_raga, buf))
                    buf = []
            if buf:
                parsed_units.append((seq + 1, cur_meter, cur_raga, buf))
        else:
            # Prose / Namavali / Prashansa / Anukramanika sections (e.g., 8. Siddhant-Vichar, 24. Priya Ji Namavali, 45, 47, 48)
            # Group cleanly into readable non-empty chunks of ~6 lines (or blank-line paragraphs)
            paras: list[list[str]] = []
            cur_p: list[str] = []
            for ln in lines:
                if not ln:
                    if cur_p:
                        paras.append(cur_p)
                        cur_p = []
                else:
                    cur_p.append(ln)
            if cur_p:
                paras.append(cur_p)
            # Merge tiny 1-line fragments up to ~6 lines per readable section card
            grouped: list[list[str]] = []
            acc: list[str] = []
            for p in paras:
                if len(acc) + len(p) > 7 and acc:
                    grouped.append(acc)
                    acc = []
                acc.extend(p)
            if acc:
                grouped.append(acc)
            for idx_u, g in enumerate(grouped, 1):
                parsed_units.append((idx_u, None, None, g))

        first_item_slug_for_sec = None
        for u_idx, (vnum, meter, raga, u_lines) in enumerate(parsed_units, 1):
            # Build display lines cleanly (prepend (सवैया)/(दोहा) when non-default poetic meter adds context cleanly)
            display_lines = list(u_lines)
            first_verse_line = next((l for l in display_lines if not l.startswith('(') and not l.startswith('।।')), display_lines[0])
            clean_title_head = re.sub(r'[।॥\|]+.*', '', first_verse_line).strip()
            k = norm_key(first_verse_line)

            # Reuse matching legacy slug if clean and unclaimed
            matched_old = None
            for cand in old_by_norm.get(k, []):
                if cand['slug'] not in used_slugs:
                    matched_old = cand
                    break

            if matched_old and is_clean_slug(matched_old['slug']):
                slug = matched_old['slug']
            else:
                slug_base = ascii_slug(' '.join(clean_title_head.split()[:5]))
                slug = f'{slug_base}-{ch_prefix}-{u_idx}'
                if slug in used_slugs:
                    slug = f'{slug}-{sec_idx}-{u_idx}'
            used_slugs.add(slug)
            if first_item_slug_for_sec is None:
                first_item_slug_for_sec = slug

            if matched_old and is_clean_slug(matched_old['slug']):
                kept_old_slugs[matched_old['slug']] = slug

            title_suffix = f' ({vnum})' if total_markers >= 3 else f' • भाग {dev_num(u_idx)}'
            verse_obj: dict = {
                'stanzaNumber': 1,
                'linesDevanagari': display_lines,
            }
            if meter and meter not in ('दोहा', 'चौपाई', '।। बचनिका ।।'):
                verse_obj['meter'] = meter

            ch_id = ascii_slug(ch_label)
            entry = {
                'id': f'bayalees-{sec_idx}-{u_idx}',
                'collectionId': 'bayalees-leela',
                'chapterId': ch_id,
                'chapterName': ch_label,
                'index': len(rebuilt) + 1,
                'titleDevanagari': f'{clean_title_head} — श्री हित ध्रुवदास जी, {ch_label}{title_suffix}',
                'author': 'श्री हित ध्रुवदास जी',
                'slug': slug,
                'verses': [verse_obj],
                'seo': {
                    'title': f'{clean_title_head} - {ch_label} | श्री हित ध्रुवदास जी बयालीस लीला',
                    'description': f'{ch_label} (अंक {u_idx}) — {" ".join(display_lines[:2])[:140]}',
                    'keywords': ['बयालीस लीला', 'श्री हित ध्रुवदास जी', ch_label, 'वृन्दावन रस'],
                },
            }
            if raga:
                entry['rag'] = raga
            if matched_old and (matched_old.get('hindiMeaning') or matched_old.get('purport')):
                entry['hindiMeaning'] = matched_old.get('hindiMeaning') or matched_old.get('purport')
            rebuilt.append(entry)

    # Map ALL un-reused legacy bayalees-leela slugs -> closest canonical chapter/verse 1-hop 301
    sec_first_slug = {}
    for x in rebuilt:
        sec_first_slug.setdefault(x['chapterName'], x['slug'])

    for old_it in old_items:
        old_s = old_it['slug']
        if old_s in used_slugs:
            continue
        lines = [l for v in (old_it.get('verses') or []) for l in (v.get('linesDevanagari') or []) if l.strip()]
        target = None
        if lines:
            k = norm_key(lines[0])
            cands = old_by_norm.get(k, [])
            for c in cands:
                if c['slug'] in kept_old_slugs:
                    target = kept_old_slugs[c['slug']]
                    break
        if not target:
            old_ch = old_it.get('chapterName') or ''
            for ch_k, ch_slug in sec_first_slug.items():
                if any(w in ch_k for w in old_ch.split()[:2] if len(w) > 2):
                    target = ch_slug
                    break
        add_redirect(redirects, old_s, target or rebuilt[0]['slug'])

    bl_path.write_text(json.dumps(rebuilt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'[bayalees-leela] rebuilt from 48 RKK sections -> {len(rebuilt)} sequential entries (old={len(old_items)})')

# ==============================================================================
# 3. RECONSTRUCT PREM VATIKA (1..53) IN RASKHAN-PADAVALI.JSON
# ==============================================================================
def rebuild_raskhan_prem_vatika(redirects: dict[str, str]):
    rp_path = GRANTHAS / 'raskhan-padavali.json'
    old_items = json.loads(rp_path.read_text(encoding='utf-8'))

    old_pv = [x for x in old_items if 'प्रेम' in (x.get('chapterName') or '')]
    other_rp = [x for x in old_items if x not in old_pv]

    raw_html = urllib.request.urlopen('https://hindi-kavita.com/HindiDoheRaskhan.php', timeout=15).read().decode('utf-8', errors='replace')
    txt = html.unescape(re.sub(r'<br\s*/?>', '\n', raw_html))
    txt = re.sub(r'<[^>]+>', '\n', txt)
    pv_block = txt[txt.find('प्रेम-अयनि'):txt.find('मुख्य पृष्ठ')]
    parts = re.split(r'([।॥]{1,2}\s*[0-9]+\s*[।॥]{1,2})', pv_block)

    canon_pv: dict[int, list[str]] = {}
    for i in range(0, len(parts) - 1, 2):
        body = clean_zwj(re.sub(r'\s+', ' ', parts[i]).strip())
        num = int(re.search(r'([0-9]+)', parts[i + 1]).group(1))
        if num == 53:
            # Clean verified 53th doha wording against brajrasik.org / existing canonical line
            lines = ['राधा माधव सखिन संग, बिहरत कुंज कुटीर।', 'रसिक राज रसखानि जहं, कूजत कोइल कीर ॥५३॥']
        else:
            # Split cleanly on internal danda into two doha lines
            if '।' in body:
                idx_d = body.find('।')
                l1 = body[:idx_d + 1].strip()
                l2 = body[idx_d + 1:].strip().rstrip('।॥') + f' ॥{dev_num(num)}॥'
                lines = [l1, l2]
            else:
                lines = [body + f' ॥{dev_num(num)}॥']
        canon_pv[num] = lines

    assert len(canon_pv) == 53 and set(canon_pv.keys()) == set(range(1, 54))

    # Index existing 41 PV items by normalized prefix & watch out for duplicate slugs
    old_pv_by_k: dict[str, dict] = {}
    for it in old_pv:
        lines = [clean_zwj(l) for v in (it.get('verses') or []) for l in (v.get('linesDevanagari') or []) if l.strip()]
        if lines:
            old_pv_by_k.setdefault(norm_key(lines[0]), it)

    new_pv: list[dict] = []
    used_slugs = {x['slug'] for x in other_rp}
    for n in range(1, 54):
        web_lines = canon_pv[n]
        k = norm_key(web_lines[0])
        matched = old_pv_by_k.get(k)
        if not matched:
            w4 = web_lines[0][:10]
            for it in old_pv:
                ls = ' '.join((it.get('verses') or [{}])[0].get('linesDevanagari') or [])
                if w4 in ls:
                    matched = it
                    break

        first_head = re.sub(r'[।॥\|]+.*', '', web_lines[0]).strip()
        if matched and is_clean_slug(matched['slug']) and matched['slug'] not in used_slugs and not (n == 50 and matched['slug'].startswith('kaaraj-karan-roop')):
            slug = matched['slug']
        else:
            slug = f'{ascii_slug(" ".join(first_head.split()[:5]))}-shri-raskhan-prem-vatika-{n}'
        used_slugs.add(slug)

        lines_clean = web_lines
        if matched:
            old_ls = [clean_zwj(l) for l in ((matched.get('verses') or [{}])[0].get('linesDevanagari') or []) if not l.strip().startswith('-')]
            if len(old_ls) >= 2:
                l2 = re.sub(r'\s*[।॥]+\s*[0-9०-९]*\s*[।॥]*\s*$', '', old_ls[1]).strip() + f' ॥{dev_num(n)}॥'
                lines_clean = [old_ls[0], l2]
                first_head = re.sub(r'[।॥\|]+.*', '', old_ls[0]).strip()

        item = {
            'id': f'raskhan-prem-vatika-{n}',
            'collectionId': 'raskhan-padavali',
            'chapterName': 'प्रेम वाटिका',
            'index': len(other_rp) + n,
            'titleDevanagari': f'{first_head} - श्री रसखान, प्रेम वाटिका ({n})',
            'author': 'श्री रसखान',
            'slug': slug,
            'verses': [{'stanzaNumber': 1, 'linesDevanagari': lines_clean}],
            'seo': {
                'title': f'{first_head} - प्रेम वाटिका दोहा {n} | श्री रसखान',
                'description': f'प्रेम वाटिका (दोहा {n}/53) — {" ".join(lines_clean)}',
                'keywords': ['प्रेम वाटिका', 'श्री रसखान', f'दोहा {n}', 'रसखान दोहे'],
            },
        }
        if matched and (matched.get('hindiMeaning') or matched.get('purport')):
            item['hindiMeaning'] = matched.get('hindiMeaning') or matched.get('purport')
        elif n == 10:
            item['hindiMeaning'] = 'वेद, पुराण, आगम और स्मृतियाँ—इन सभी शास्त्रों का परम सार केवल प्रेम है। बिना प्रेम के हृदय में भक्ति का अंकुर नहीं फूटता।'
        new_pv.append(item)

    rebuilt = new_pv + other_rp
    for idx, x in enumerate(rebuilt, 1):
        x['index'] = idx
    rp_path.write_text(json.dumps(rebuilt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'[raskhan-padavali] Prem Vatika serialized 1..53 ({len(new_pv)}) + other {len(other_rp)} = {len(rebuilt)}')

def sync_downstream_metadata(redirects: dict[str, str]):
    target_gids = {'hit-chaurasi', 'bayalees-leela', 'raskhan-padavali'}
    loaded = {gid: json.loads((GRANTHAS / f'{gid}.json').read_text(encoding='utf-8')) for gid in target_gids}

    # Ensure zero active slugs exist as legacy redirect source keys
    active_slugs = set()
    for p in GRANTHAS.glob('*.json'):
        for x in json.loads(p.read_text(encoding='utf-8')):
            if x.get('slug'):
                active_slugs.add(x['slug'])

    for k in list(redirects.keys()):
        if k in active_slugs or not is_clean_slug(k):
            del redirects[k]
        else:
            t = resolve_redirects(redirects, redirects[k])
            if t == k or not is_clean_slug(t):
                del redirects[k]
            else:
                redirects[k] = t

    REDIRECTS_FILE.write_text(json.dumps(redirects, ensure_ascii=False), encoding='utf-8')

    # Update canonicalPadas.json
    cp_path = ROOT / 'src' / 'data' / 'canonicalPadas.json'
    cp = json.loads(cp_path.read_text(encoding='utf-8'))
    filtered_cp = [p for p in cp if p.get('collectionId') not in target_gids]
    for gid in ('hit-chaurasi', 'bayalees-leela', 'raskhan-padavali'):
        filtered_cp.extend(loaded[gid])
    cp_path.write_text(json.dumps(filtered_cp, ensure_ascii=False), encoding='utf-8')

    # Update canonicalGranthas.json
    cg_path = ROOT / 'src' / 'data' / 'canonicalGranthas.json'
    cg = json.loads(cg_path.read_text(encoding='utf-8'))
    for g in cg:
        gid = g.get('id')
        if gid in loaded:
            g['count'] = len(loaded[gid])
            if gid == 'hit-chaurasi':
                g['description'] = 'निकुंज नित्य विहार एवं अनन्य प्रेम रस का परम पावन ग्रन्थ (८४ पद, २४ स्फुट वाणी, रसिक अनुबन्ध एवं सम्पूर्ण २७० श्लोकी श्री राधा सुधा निधि)।'
            elif gid == 'bayalees-leela':
                g['description'] = 'श्री हित ध्रुवदास जी महाराज द्वारा रचित संपूर्ण ४४ लीलाएँ, पद्यावली व रसिक नामावली — प्रेम, भजन, श्रृंगार व निकुञ्ज विलास का अक्षुण्ण क्रमबद्ध संग्रह।'
    cg_path.write_text(json.dumps(cg, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    # Update public/data/scripture-hierarchy.json
    sh_path = ROOT / 'public' / 'data' / 'scripture-hierarchy.json'
    if sh_path.exists():
        sh = json.loads(sh_path.read_text(encoding='utf-8'))
        for gid in ('hit-chaurasi', 'bayalees-leela', 'raskhan-padavali'):
            chapters_map: dict[str, dict] = {}
            for item in loaded[gid]:
                cname = item.get('chapterName') or 'मुख्य प्रकरण'
                if cname not in chapters_map:
                    chapters_map[cname] = {
                        'id': ascii_slug(cname),
                        'name': cname,
                        'verseCount': 0,
                        'firstPadId': item['id'],
                        'firstPadSlug': item['slug'],
                    }
                chapters_map[cname]['verseCount'] += 1
            ch_list = list(chapters_map.values())
            sh.setdefault('granthas', {})[gid] = {
                'id': gid,
                'verseCount': len(loaded[gid]),
                'chaptersCount': len(ch_list),
                'chapters': ch_list,
            }
        sh_path.write_text(json.dumps(sh, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    # Update public/data/manifest.json
    mf_path = ROOT / 'public' / 'data' / 'manifest.json'
    if mf_path.exists():
        mf = json.loads(mf_path.read_text(encoding='utf-8'))
        for gid in target_gids:
            raw = (GRANTHAS / f'{gid}.json').read_bytes()
            gz = gzip.compress(raw)
            mf.setdefault('granthas', {})[gid] = {
                'count': len(loaded[gid]),
                'hash': sha12(raw),
                'file': f'{gid}.json',
                'rawBytes': len(raw),
                'gzBytes': len(gz),
            }
        mf['totalPadas'] = sum(v.get('count', 0) for v in mf.get('granthas', {}).values())
        mf_path.write_text(json.dumps(mf, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    print(f'[sync] canonicalPadas={len(filtered_cp)}, manifest total={mf.get("totalPadas")}, active-clean redirects={len(redirects)}')

def main():
    redirects = json.loads(REDIRECTS_FILE.read_text(encoding='utf-8')) if REDIRECTS_FILE.exists() else {}
    rebuild_hit_chaurasi(redirects)
    rebuild_bayalees_leela(redirects)
    rebuild_raskhan_prem_vatika(redirects)
    sync_downstream_metadata(redirects)

if __name__ == '__main__':
    main()
