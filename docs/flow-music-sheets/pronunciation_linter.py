#!/usr/bin/env python3
"""
Vrindopnisad Flow Music (Lyria 4) Devanagari Pronunciation Linter & Gate.
Audits every lyric block and Style prompt in docs/flow-music-sheets/*.md WITHOUT
ever modifying canonical scripture JSON files.

Checks:
  1. Unicode NFC normalization & zero invisible characters (ZWJ/ZWNJ/NBSP/BOM).
  2. Strict Hindi-Braj Diction Lock presence inside every Style prompt
     (guards 'को' != 'कौ', 'कै' != 'कई', pure monophthongs, no Western glides).
  3. High-risk vowel collisions: को mixed with कौ/कौं, standalone कै/पै/दै/भै/लै.
  4. Broken Sanskrit sandhi line-wraps (र्वृ, र्वा, न्या, रनु, स्तस्या, मगा धम, ऽ).
  5. Dense unspaced Sanskrit samasas (> 18 chars) needing authentic padacched spaces.
  6. Stray print punctuation (। ॥ digits quotes) inside lyric blocks.
"""
import glob
import os
import re
import sys
import unicodedata

SHEETS_DIR = os.path.dirname(os.path.abspath(__file__))
DICTION_MARKER = "monophthong"
LONG_SAMASA_LIMIT = 18
BAD_FRAGMENTS = ("र्वृ", "मंगमनंग", "न्यादाय", "न्यावर्त्त", "रनुगीय", "रतिमद्रहस्य", "धमबाध", "स्तस्या", "ऽ")
BAD_LINE_STARTS = ("र्वा",)
PUNCT_RE = re.compile(r"[।॥,;:!?\.\-\u0966-\u096f0-9()\"'“”‘’]")
WORD_RE = re.compile(r"[\u0900-\u097F\u093C\u0901-\u0903\u093E-\u094F\u0951-\u0954]+")
INVISIBLES = {0x200B, 0x200C, 0x200D, 0x00A0, 0xFEFF}


def audit_sheet(path):
    name = os.path.basename(path)
    raw = open(path, encoding="utf-8").read()
    issues = []

    if raw != unicodedata.normalize("NFC", raw):
        issues.append("NFC: non-normalized Unicode characters found")
    invis = sorted(set(f"U+{ord(c):04X}" for c in raw if ord(c) in INVISIBLES))
    if invis:
        issues.append(f"INVIS: {invis}")

    styles = re.findall(r"-\s*\*\*Style(?:\s+Prompt)?:\*\*\s*`([^`]+)`", raw)
    missing_diction = sum(1 for s in styles if DICTION_MARKER not in s.lower())
    if styles and missing_diction:
        issues.append(f"DICTION_LOCK_MISSING: {missing_diction}/{len(styles)} Style prompts lack monophthong vowel lock")

    lyrics_blocks = re.findall(r"```\n(.*?)\n```", raw, re.S)
    ko_mix = 0
    standalone_ai = []
    samasas = []
    frags = []
    punct = set()

    for block in lyrics_blocks:
        words = WORD_RE.findall(block)
        has_ko = any(w in ("को", "सो", "जो", "हो") for w in words)
        has_au = any(w in ("कौ", "कौं", "तोकौं", "मोकौं", "तुमकौं", "सौं", "हौं", "तेरौ", "मेरौ", "बुरौ", "अपनौ") for w in words)
        if has_ko and has_au:
            ko_mix += 1
        for w in words:
            if w in ("कै", "पै", "दै", "भै", "लै", "तै", "सै"):
                standalone_ai.append(w)
            if len(w) > LONG_SAMASA_LIMIT:
                samasas.append((len(w), w))
        for frag in BAD_FRAGMENTS:
            if frag in block:
                frags.append(frag)
        for line in block.splitlines():
            ls = line.strip()
            for prefix in BAD_LINE_STARTS:
                if ls.startswith(prefix) or f" {prefix}" in ls:
                    frags.append(f"^{prefix}")
        if "कैसीयैब" in block:
            standalone_ai.append("कैसीयैब(SOURCE_PRINT_READING)")
        for p in PUNCT_RE.findall(block):
            punct.add(p)

    if frags:
        issues.append(f"BROKEN_SANDHI_OR_TYPO: {sorted(set(frags))}")
    if samasas:
        issues.append(f"LONG_SAMASA({len(samasas)}): {[w for _, w in samasas[:5]]}")
    if punct:
        issues.append(f"PUNCT: {sorted(punct)}")
    if ko_mix:
        issues.append(f"INFO_O_AU_MIX_TRACKS: {ko_mix} (require Diction Lock)")
    if standalone_ai:
        issues.append(f"INFO_STANDALONE_AI: {sorted(set(standalone_ai))} (require single-syllable Diction Lock)")

    return name, len(styles), issues


def main():
    targets = sys.argv[1:] or sorted(
        glob.glob(os.path.join(SHEETS_DIR, "19*.md"))
        + glob.glob(os.path.join(SHEETS_DIR, "2[0-9]*.md"))
    )
    hard_fails = 0
    print(f"Auditing {len(targets)} Flow Music sheets...\n")
    for p in targets:
        name, n_styles, issues = audit_sheet(p)
        hard = [i for i in issues if not i.startswith("INFO_")]
        status = "PASS" if not hard else "FAIL"
        if hard:
            hard_fails += 1
        print(f"[{status}] {name} ({n_styles} tracks)")
        for i in issues:
            print(f"   - {i}")
    print(f"\nSummary: {len(targets) - hard_fails}/{len(targets)} PASS | {hard_fails} FAIL")
    sys.exit(1 if hard_fails else 0)


if __name__ == "__main__":
    main()
