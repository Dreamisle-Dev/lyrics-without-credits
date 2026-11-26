# lyrics-without-credits

> Apple Music–style lyrics with all credits removed.

Zero-dependency lyrics credits, copyright, sponsor, platform notice, and song-header filter powered by community-maintained JSON rules.

Extracted from [Dreamisle](https://github.com/Dreameisle-Dev/Dreamisle-electron), separating all dictionaries and patterns into structured JSON files under `rules/` so music listeners and developers across any language can easily contribute missing patterns and reuse the ruleset.

[中文](./README.md) | English

## Features

- **Zero runtime dependencies**: Pure native ESM working in Node.js 20.10+, modern browsers, Electron (`file://`), Deno, and Bun.
- **Data-driven JSON rules**: All CJK/EN labels, suffixes, platform notices, exclusions, and regex patterns live in `rules/*.json` — easy to edit directly on GitHub and reusable from Rust, Python, Swift, Kotlin, etc.
- **Anti-false-positive & ReDoS-safe**: Whole-line matching with explicit guardrails for real lyrics, bilingual ` | ` lines, and vocal/instrument section cues (`合唱：`, `[Chorus]`, `Written in the stars`, etc.).
- **Complete cleaning pipeline**:
  - `isCreditLine(text)` — Single-line credit/copyright/sponsor/platform detection
  - `explainCreditLine(text)` — Returns which rule matched for debugging
  - `stripCreditLines(lines)` — Multi-line credit cleanup (wrapped slash name lists, wrap connectors, credit-only translations)
  - `stripSongHeader(lines, song, metadata?)` — Removes opening `Title - Artist` / `Artist - Title` headers (first 5 lines)
  - `stripLyrics(lines, options?)` — Runs both `stripCreditLines` and `stripSongHeader`
  - `createCreditsFilter({ rules?, extraRules? })` — Custom/extended rule instances without mutating defaults

## Usage

```js
import {
  isCreditLine,
  explainCreditLine,
  stripLyrics,
  createCreditsFilter,
} from 'lyrics-without-credits';

isCreditLine('作词/作曲：周杰伦'); // true
isCreditLine('Mixed & Mastered by Bob Ludwig'); // true
isCreditLine('Written in the stars'); // false

explainCreditLine('Vocals Recorded at Abbey Road Studios');
// => { matched: true, rule: 'en-at', candidate: 'Vocals Recorded at Abbey Road Studios' }

const cleaned = stripLyrics(
  [
    { time: 0, text: 'Alan Walker - Faded' },
    { time: 100, text: 'Produced by Alan Walker' },
    { time: 1000, text: 'You were the shadow to my light' },
  ],
  { song: { title: 'Faded', artist: 'Alan Walker/Iselin Solheim' } }
);
// => [{ time: 1000, text: 'You were the shadow to my light' }]
```

## Contributing Missing Credits or False Positives

- **No coding required**: Open a [Missed Credit Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml) or [False Positive Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml) and paste the verbatim lyric lines.
- **Pull Requests**: Edit the appropriate file in [`rules/`](./rules/), add a fixture line in `test/fixtures/credit-lines.json` or `test/fixtures/real-lyrics.json`, and run `npm test` (Node.js 20.10+, zero `npm install` needed). See [CONTRIBUTING.md](./CONTRIBUTING.md) for details.

## License

[CC0 1.0 Universal](./LICENSE)
