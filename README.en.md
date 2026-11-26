# lyrics-without-credits

> Apple Music–style lyrics with all credits removed.

Zero-dependency lyrics credit, copyright, sponsor, platform notice, and song-header filter with pure JSON rules, used by [Dreamisle](https://github.com/Dreameisle-Dev/Dreamisle-electron) and reusable in other music players.

[中文](./README.md) | English

## Features

- **Single-line detection (`isCreditLine` / `explainCreditLine`)**: Matches CJK/EN credit labels, chained labels, colon-prefix suffixes, copyright/sponsor/award statements, and music platform notices on a whole-line basis, with rule diagnostics via `explainCreditLine`.
- **Multi-line cleanup (`stripCreditLines`)**: Removes credit lines along with wrapped slash/enumeration name lists following empty-colon credits, wrap connectors between credit lines, and credit-only translations without dropping real original lyrics.
- **Song-header removal (`stripSongHeader`)**: Scans the first 5 lines to strip `Title - Artist` / `Artist - Title` / album header lines using track or LRC metadata, handling bracketed annotations and reordered multi-artist credits.
- **Pure JSON rules (`rules/*.json`)**: Dictionaries, exclusions, and full-line regex patterns are stored separately as JSON so non-JS projects can consume them directly.

## Requirements

- Node.js 20.10+ or an ESM runtime supporting JSON Import Attributes (`import ... with { type: 'json' }`; verified on Node 20/22 and Electron 40).
- Zero runtime dependencies and no build step.

## Usage

Not published to npm yet. Add it as a Git submodule or clone the repository directly:

```bash
git submodule add https://github.com/Dreameisle-Dev/lyrics-without-credits.git packages/lyrics-without-credits
```

```js
import {
  isCreditLine,
  explainCreditLine,
  stripLyrics,
  createCreditsFilter,
} from './packages/lyrics-without-credits/src/index.js';

isCreditLine('作词/作曲：周杰伦'); // true
isCreditLine('Mixed & Mastered by Bob Ludwig'); // true
isCreditLine('Written in the stars'); // false

explainCreditLine('Vocals Recorded at Abbey Road Studios');
// { matched: true, rule: 'en-at', candidate: 'Vocals Recorded at Abbey Road Studios' }

const cleaned = stripLyrics(
  [
    { time: 0, text: 'Alan Walker - Faded' },
    { time: 100, text: 'Produced by Alan Walker' },
    { time: 1000, text: 'You were the shadow to my light' },
  ],
  { song: { title: 'Faded', artist: 'Alan Walker/Iselin Solheim' } }
);
// [{ time: 1000, text: 'You were the shadow to my light' }]

const custom = createCreditsFilter({
  extraRules: { enLabels: ['sound designer'] },
});
custom.isCreditLine('Sound Designer: Jane Doe'); // true
```

TypeScript declarations are available in [types/index.d.ts](./types/index.d.ts).

## Scope & Limitations

- **No LRC parser included**: Parse `.lrc` files into `{ text, translation?, ... }[]` first, or call `isCreditLine` per line.
- **Whole-line matching only**: Never truncates inline text, avoiding accidental removal of lyrics on the same line.
- **Explicit Simplified/Traditional Chinese entries**: No automatic S2T/T2S conversion; add both variants when contributing Chinese labels.

## Contributing & Testing

- **Report lines via Issue**: Open a [Missed Credit Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml) or [False Positive Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml) with verbatim lyric lines.
- **Pull Requests**: Edit the relevant file in `rules/`, add test cases in `test/fixtures/credit-lines.json` or `test/fixtures/real-lyrics.json`, and run `npm test`. See [CONTRIBUTING.md](./CONTRIBUTING.md).

```bash
npm test
npm run validate:rules
```

## License

[CC0 1.0 Universal](./LICENSE)
