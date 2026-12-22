# 🎼 Vrindopnishad — Google Flow Music Master Production Index

> **Standard:** Native Sanskrit & Devanagari Diction • *Sur–Lay–Taan* Locked • Google Flow Music 6-Point Zero Vocal-Twist Protocol  
> **Directory:** `/Users/sakhi/Code/vrindopnisad/docs/flow-music-sheets/`

---

## Master Raag, Tonic (`Sa`), Taal & Partition Matrix

| # | Title | Tradition / Source | Verses | Raag & Tonic (`Sa`) | Taal & BPM | Flow Parts (≤3,000 chars each) | File |
|---|---|---|---|---|---|---|---|
| 1 | **Shri Radha Kripa Kataksh Stotram** (`राधा कृपा कटाक्ष स्तोत्रम्`) | Urdhvamnaya Tantra | 1–19 (Complete) | **Raag Yaman** (`Sa = D`) | **6/8 Dadra** (`78 BPM`) | 2 Parts (1–10, 11–19) | [01-radha-kripa-kataksh.md](./01-radha-kripa-kataksh.md) |
| 2 | **Bhishma Stuti** (`भीष्म स्तुति`) | Śrīmad Bhāgavatam 1.9.32–42 | 32–42 (11 verses) | **Raag Bhairav** (`Sa = D`) | **4/4 Kaherwa** (`72 BPM`) | 1 Part (Complete) | [02-bhishma-stuti.md](./02-bhishma-stuti.md) |
| 3 | **Gajendra Moksha Stuti** (`गजेन्द्र मोक्ष स्तुति`) | Śrīmad Bhāgavatam 8.3.2–33 | 1–33 (Complete) | **Raag Darbari Kanada** (`Sa = C#`) | **4/4 Kaherwa** (`68 BPM`) | 3 Parts (1–11, 12–22, 23–33) | [03-gajendra-moksha-stuti.md](./03-gajendra-moksha-stuti.md) |
| 4 | **Kunti Stuti** (`कुन्ती स्तुति`) | Śrīmad Bhāgavatam 1.8.18–43 | 18–43 (26 verses) | **Raag Desh** (`Sa = C`) | **4/4 Kaherwa** (`76 BPM`) | 2 Parts (18–30, 31–43) | [04-kunti-stuti.md](./04-kunti-stuti.md) |
| 5 | **Geet Govindam — Dashavatara Stotram** (`गीत गोविन्दम् — दशावतार`) | Śrī Jayadeva Gosvāmī (Sarga 1) | Dhruvam + 1–10 (11 verses) | **Raag Bihag** (`Sa = D`) | **4/4 Kaherwa** (`82 BPM`) | 1 Part (Complete) | [05-geet-govindam.md](./05-geet-govindam.md) |
| 6 | **Govinda Damodara Stotram** (`गोविन्द दामोदर माधवेति`) | Śrī Bilvamaṅgala Ṭhākura | 1–71 (Complete) | **Raag Bhupali** (`Sa = D`) | **4/4 Kaherwa** (`84 BPM`) | 5 Parts (1–15, 16–30, 31–45, 46–60, 61–71) | [06-govinda-damodara-madhaveti.md](./06-govinda-damodara-madhaveti.md) |
| 7 | **Gopi Geet** (`गोपी गीत`) | Śrīmad Bhāgavatam 10.31.1–19 | 1–19 (Complete) | **Raag Bhairavi** (`Sa = C#`) | **6/8 Dadra** (`74 BPM`) | 2 Parts (1–10, 11–19) | [07-gopi-geet.md](./07-gopi-geet.md) |
| 8 | **Ahe Neela Saila** (`आहे नील शैल`) | Bhakta Salabega (Odia / Devanagari) | Ghosha + 1–6 (7 verses) | **Raag Pahadi** (`Sa = D`) | **4/4 Kaherwa** (`76 BPM`) | 1 Part (Complete) | [08-ahe-neela-saila.md](./08-ahe-neela-saila.md) |

---

## Mandatory Google Flow Music Rules (Never Break)

1. **Minimal Flow-Safe Tags Only:** Use ONLY `[Intro]`, `[Verse]`, `[Chorus]`, `[Instrumental Interlude]`, and `[Outro]` in the Lyrics box. Never put `(Male)`, `(Female)`, `(Choir)`, or `(Verse 1)` inline.
2. **Short 2–3 Line Sung Blocks:** Every verse is split into clean half-line phrases (one phrase per line) with `[Instrumental Interlude]` breathers between sections so the vocalist always lands cleanly on **Sam** (Beat 1).
3. **Zero Punctuation in Lyrics Box:** No `।`, `॥`, commas, hyphens, slashes, verse numbers, or speaker headers (`भीष्म उवाच`, `कुन्त्युवाच`, `श्रीशुक उवाच`) inside the Flow Lyrics box.
4. **Strict 1 Raag + 1 Tonic (`Sa`) + 1 BPM + 3–4 Instruments Max:** Never mix two raags in one Style prompt. Multi-part suites share the exact same `Raag + Sa + BPM` so parts splice seamlessly in `ffmpeg`.
5. **Dry Foreground Vocal Mix:** Every Style prompt includes:
   > `Lead vocal dry, close, centered and forward; reverb and delay on instruments and ambience only; no backing vocals, harmonies, choir or humming; steady pitch, no vibrato wobble, no pop inflection, no blue notes, no autotune glide.`
6. **Character Budget:** Flow Music's `+ -> Lyrics` textarea caps at `3,000` characters. Every part below is pre-verified `< 2,800` characters.
