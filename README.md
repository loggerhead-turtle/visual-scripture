# Visual Scripture — The Book of Mormon, Illuminated

A fast, fully static study site for the Book of Mormon that keeps the *context* of every
chapter in view while you read:

- **📖 The Reader** — full scripture text (all 239 chapters / 6,604 verses, public-domain
  edition) with a **living speaker card**: as you scroll, the portrait changes to show whose
  voice you're hearing (narrator, quoted sermon, epistle, the Lord) and who they're speaking
  to, plus a synopsis, themes, dates, place, and plates source for every chapter.
- **🕰 Timeline** — a pan/zoom mind-map of both civilizations (Jaredite and Lehite bands,
  connected where the 24 gold plates enter the Nephite story). Step forward and backward in
  time, click any event to read it.
- **🗺 Internal Map** — a relative-geography map built only from the text's own distance and
  direction clues (after Sorenson and the BYU internal-model tradition), deliberately **not**
  a map of the Americas — plus an Old-World trail strip (Jerusalem → Nahom → Bountiful).
  Every chapter links to where it happens; every place links back to its chapters.
- **🥇 The Plates** — a flow diagram of how five records (brass, small, large, the 24 Jaredite
  plates, and Mormon/Moroni's own words) became one book. Every book and chapter in the
  reader is color-coded by its source record.
- **🎭 The Cast** — 70+ characters and 14 peoples/groups as illustrated cards, grouped under
  the book where they first appear, with bios, relationships, and every chapter they're in.
- **🌳 Allegories** — interactive visual guides to Lehi's dream (every symbol glossed from
  Nephi's interpretation), Zenos's olive-tree allegory (five animated stages of the vineyard),
  and the Liahona as Alma likens it.
- **🔎 Story Navigator** — 46 famous stories, searchable and filterable, jumping straight to
  chapter and verse.
- **🎙 General Conference** — every conference talk since 1942 that cites scripture (5,600+),
  browsable **by date** (decade → year → April/October session) or **by speaker** (A–Z, most
  talks, most recent), plus an **Insights** page (which volume each decade quotes, the most-quoted
  verses and chapters). Each talk gets the same cross-referencing as a chapter: every passage it
  cites (with the verse text, linked into the reader), its scripture "fingerprint" across the five
  volumes, the themes, people and places of those passages, and the talks that cite the most
  similar scripture. Each speaker gets a profile: favourite verses, most-cited books and chapters,
  recurring themes, talks per year, and speakers with a similar scripture profile. The reader's
  conference card links each citing talk to its page. Talk text is not reproduced — each talk
  links to its official page.
- **🕯 Advent** — a family candle calendar for the four Sundays before Christmas (Hope, Peace,
  Joy, Love) and the Christ candle on Christmas Eve: a wreath lit to today's date, passages from
  the Bible and Book of Mormon printed in full to read aloud (each linked into the reader), a
  question for family discussion, Tabernacle Choir recordings, and the conference talks that cite
  each week's verses. Content is in `data/advent.json`; a banner appears on the home page from a
  week before Advent until Epiphany.
- **👤 My Study** — local-first profiles (no server, no tracking): sign in to bookmark
  chapters and verses, highlight verses in five colours, write per-verse notes, and pick up
  reading exactly where you left off. Everything is stored in your browser's localStorage
  per profile and can be exported/imported as a JSON file to move between devices. An
  optional password is a convenience lock for shared devices (PBKDF2-SHA-256 hash with a
  random salt — the password itself is never stored), not encryption: anyone who can open
  the browser's storage can read the notes. See SECURITY.md. Tap any verse in the reader to
  highlight, note, or bookmark it.
- **📱 Mobile speaker drawer** — on phones in portrait, the "who is speaking to whom,
  when and where" rail becomes a pull-over drawer: a handle on the right edge (showing the
  current speaker's face, live as you scroll) slides the full context card over the text.

Everything is plain HTML/CSS/ES-modules + JSON — **no build step, no server code, no
dependencies** — so it hosts for free anywhere static files can live.

## Run locally

```bash
cd visual-scripture
python3 -m http.server 8080     # or: npx serve
# open http://localhost:8080
```

## Deploy — Render (free)

The repo contains `render.yaml` (a free **static site**):

1. Push this repo to GitHub.
2. In the Render dashboard: **New → Blueprint**, pick this repo, accept the defaults.
3. Done — Render serves the site from its CDN at `https://<name>.onrender.com`.

## Deploy — Fly.io (free allowance)

The repo contains a `Dockerfile` (nginx, ~10 MB) and `fly.toml` configured to **sleep when
idle** so it stays within Fly's free allowance:

```bash
fly launch --no-deploy   # accepts existing fly.toml; pick your own app name
fly deploy
```

## Editing the content

All content lives in `data/`:

| File | What it holds |
|---|---|
| `data/text/<book>.json` | Verse text (public domain) |
| `data/meta/<book>.json` | Per-chapter title, synopsis, dates, place, themes, characters, and **speaker segments** (who speaks which verses, to whom) |
| `data/characters.json` | Cast bios, relationships, and portrait parameters |
| `data/places.json` | Internal-map places and coordinates |
| `data/timeline.json` | Timeline events |
| `data/stories.json` | Story navigator entries |
| `data/allegories.json` | Allegory scenes, symbols, and vineyard stages |
| `data/plates.json` | Records/plates model and per-book mapping |
| `data/conference/<book>/<c>.json` | Conference talks citing each chapter (`scripts/fetch-conference.py` → `scripts/build-conference.mjs`) |
| `data/gc/` | Generated by `node scripts/build-gc.mjs` (run after `build-conference.mjs`): the General Conference section's talk index, per-year talk analyses, and per-speaker profiles; also stamps talk ids into `data/conference/**` |
| `data/index.json` | Generated by `node scripts/build-index.mjs`: which chapters each character, theme and place appears in (used by Cast, Index and Map) |

`data/SCHEMA.md` documents the metadata format and canonical ids. After editing, run:

```bash
node scripts/validate.mjs
```

which checks that every chapter's speaker segments tile its verses exactly and that every
character/place/theme/plates id resolves.

## About the artwork

Character portraits are generated as stylized SVG from parameters in `characters.json`, so
the site is fully self-contained. Official Church art is copyrighted and therefore **not
bundled**; if you have images you're licensed to use (e.g. downloads from the
[Church Media Library](https://www.churchofjesuschrist.org/media) for personal,
noncommercial use), drop them in `assets/art/` and map them in `data/art-manifest.json`:

```json
{ "art": { "nephi1": "assets/art/nephi.jpg", "abinadi": "assets/art/abinadi.jpg" } }
```

Any mapped character instantly shows that image everywhere (reader cards, cast, timeline).

## Disclaimers

- Scripture text: the Bible is the King James Version. The Book of Mormon, Doctrine and Covenants
  and Pearl of Great Price use the standard modern chapter-and-verse wording; the words themselves
  all date from before 1931 (the newest is D&C 138, from 1918) and are in the public domain in the
  US. Only the verse text is included — none of the copyrighted study helps from the Church's
  editions (chapter summaries, section introductions, footnotes, Topical Guide, Bible Dictionary).
- Side-by-side languages: the Spanish Bible is the Reina-Valera 1909, the Portuguese Bible is
  the Bíblia Portuguesa Mundial and the French Bible is the Louis Segond 1910, all public domain
  (eBible.org), with verses realigned to the King James numbering where the editions differ. The Church's own translations
  of the Book of Mormon, Doctrine and Covenants and Pearl of Great Price are copyrighted, so the
  reader shows clearly labelled, unofficial study translations instead, translated from the
  public-domain English with AI. Every verse was checked with `scripts/check-similarity.py`
  against the Church's published text, which was used only for the comparison and is not stored.
  Any verse that was long and over 90% similar, or that shared 12 or more words in a row, was
  reworded independently. The record of each check is in `data/lang/checks/`. Ordinance prayers
  carry a note to use the Church's official words. Where no study translation exists, the reader
  links to the Church's edition.
- Commentary languages: the site's own chapter titles, synopses and speaker notes are also available
  in Spanish, Portuguese and French (`data/meta-<lang>/`), translated from the English with AI.
  The verse notes are being rewritten in English first and will be translated after. Choose the
  language in the reader; anything not yet translated falls back to English.
- Verse commentary, format 2: the rewritten notes appear only where they add something, each marked
  with its kind (Language, Literary, Historical, Prophets in conversation, Scholarship) and, where
  given, its published sources. `data/commentary/<slug>/<c>.json` is then `{ "fmt": 2, "ch", "v" }`
  (described in `js/notes.js`, checked by `scripts/commentary-format.mjs`); chapters still in the
  old one-note-per-verse array are shown as before. The reader's "Notes" control filters by kind.
- Synopses, chronology, the internal map, and all visualizations are original study aids —
  not official publications of The Church of Jesus Christ of Latter-day Saints.
- Jaredite dates are approximations; the record gives genealogy, not years. Dates elsewhere
  follow the chronology printed in LDS edition chapter footnotes.
