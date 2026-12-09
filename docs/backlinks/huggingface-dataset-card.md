---
language:
- hi
- sa
- bra
- en
license: cc-by-sa-4.0
task_categories:
- text-retrieval
- question-answering
- text-generation
tags:
- braj-bhasha
- devanagari
- sanskrit
- bhakti-literature
- vrindavan
- rasik-vani
- spiritual-texts
pretty_name: Vrindopnishad Sacred Braj Bhasha & Sanskrit Corpus
---

# Vrindopnishad Sacred Braj Bhasha & Sanskrit Corpus (वृन्दोपनिषद् 2.0)

An open, structured devotional & classical Indic text dataset curated from [Vrindopnishad Bhav](https://bhav.vrindopnishad.in) and [Vrindopnishad Path](https://path.vrindopnishad.in), covering authentic **Braj Bhasha Rasik Padavali**, **Sanskrit Epics**, raga metadata, saint attributions, and canonical web URLs.

## Dataset Summary

- **Sources:**
  - **Rasik Padavali & Saint Corpus:** [https://bhav.vrindopnishad.in](https://bhav.vrindopnishad.in) (`11,900+` indexed padas across `24` Ras collections & `131+` saints)
  - **Sanatan Epics & Chapters:** [https://path.vrindopnishad.in](https://path.vrindopnishad.in) (`Valmiki Ramayana`, `Shrimad Bhagavatam`, `Ramcharitmanas`, `Bhagavad Gita`, `Durga Saptashati`)
- **Live MCP & Search API:** `https://bhav.vrindopnishad.in/mcp` • `https://bhav.vrindopnishad.in/api/search` • `https://bhav.vrindopnishad.in/openapi.json`
- **Illustrated Verse Posters:** `https://bhav.vrindopnishad.in/poster/pad/{slug}`

## Fields

| Field | Type | Description |
|---|---|---|
| `slug` | `string` | Canonical URL slug (`/pad/{slug}`) |
| `title` | `string` | Devanagari title of the verse |
| `author` | `string` | Saint or composer attribution |
| `grantha_id` | `string` | Canonical collection identifier |
| `raga` | `string` | Classical Hindustani / Braj raga |
| `text_devanagari` | `string` | Original Devanagari verse lines |
| `canonical_url` | `string` | Permanent link on `bhav.vrindopnishad.in` |

## Citation

If you use this corpus in Indic NLP research, RAG benchmarks, or cultural archives, please cite:

```bibtex
@misc{vrindopnishad_corpus_2026,
  title        = {Vrindopnishad Sacred Braj Bhasha and Sanskrit Digital Corpus},
  author       = {Vrindopnishad Contributors},
  year         = {2026},
  howpublished = {\url{https://bhav.vrindopnishad.in}},
  note         = {Epics archive at \url{https://path.vrindopnishad.in}}
}
```
