export interface LyricLine {
  text: string;
  translation?: string;
  time?: number;
  isStatic?: boolean;
  [key: string]: unknown;
}

export interface SongMetadata {
  title?: string;
  artist?: string;
  album?: string;
}

export interface SpecialPatternRule {
  id: string;
  description?: string;
  pattern: string;
  flags?: string;
  examples?: string[];
}

export interface CreditRules {
  cjkLabels: readonly string[];
  enLabels: readonly string[];
  zhSuffixes: readonly string[];
  enSuffixes: readonly string[];
  platforms: {
    names: readonly string[];
    noticeKeywords: readonly string[];
    reverseNoticeKeywords: readonly string[];
  };
  exclusions: {
    emptyColonCue: readonly string[];
    cnAltDelim: readonly string[];
    enPipeEq: readonly string[];
    bracketTagCue: readonly string[];
  };
  spaceCredits: {
    cnSpaceLabels: readonly string[];
    cnOrdinalInstruments: readonly string[];
    enPlayedInstruments: readonly string[];
    emptyColonOrgSuffixes: readonly string[];
    wrapConnectors: readonly string[];
  };
  specialPatterns: readonly (SpecialPatternRule | RegExp)[];
}

export type PartialCreditRules = {
  cjkLabels?: readonly string[];
  enLabels?: readonly string[];
  zhSuffixes?: readonly string[];
  enSuffixes?: readonly string[];
  platforms?: Partial<CreditRules['platforms']>;
  exclusions?: Partial<CreditRules['exclusions']>;
  spaceCredits?: Partial<CreditRules['spaceCredits']>;
  specialPatterns?: readonly (SpecialPatternRule | RegExp)[];
};

export interface CreateCreditsFilterOptions {
  /** Replace some or all sections of the default rule set. */
  rules?: PartialCreditRules;
  /** Append extra labels, suffixes, platforms, exclusions, or regexes onto the base rules. */
  extraRules?: PartialCreditRules;
}

export interface ExplainResult {
  matched: boolean;
  rule: string | null;
  candidate: string | null;
}

export interface StripSongHeaderOptions {
  /** Maximum number of leading lines to scan for song/artist headers (default: 5). */
  scanLines?: number;
}

export interface StripLyricsOptions extends StripSongHeaderOptions {
  song?: SongMetadata | null;
  metadata?: SongMetadata | null;
}

export interface CreditsFilter {
  readonly rules: CreditRules;
  isCreditLine(text: string): boolean;
  explainCreditLine(text: string): ExplainResult;
  stripCreditLines<T extends LyricLine>(lines: readonly T[]): T[];
  stripSongHeader<T extends LyricLine>(
    lines: readonly T[],
    song?: SongMetadata | null,
    lrcMetadata?: SongMetadata | null,
    options?: StripSongHeaderOptions
  ): T[];
  stripLyrics<T extends LyricLine>(lines: readonly T[], options?: StripLyricsOptions): T[];
}

export declare const defaultRules: CreditRules;

export declare function resolveRules(options?: CreateCreditsFilterOptions): CreditRules;

export declare function createCreditsFilter(options?: CreateCreditsFilterOptions): CreditsFilter;

export declare function isCreditLine(text: string): boolean;

export declare function explainCreditLine(text: string): ExplainResult;

export declare function stripCreditLines<T extends LyricLine>(lines: readonly T[]): T[];

export declare function stripSongHeader<T extends LyricLine>(
  lines: readonly T[],
  song?: SongMetadata | null,
  lrcMetadata?: SongMetadata | null,
  options?: StripSongHeaderOptions
): T[];

export declare function stripLyrics<T extends LyricLine>(
  lines: readonly T[],
  options?: StripLyricsOptions
): T[];

declare const lyricsWithoutCredits: {
  defaultRules: typeof defaultRules;
  resolveRules: typeof resolveRules;
  createCreditsFilter: typeof createCreditsFilter;
  isCreditLine: typeof isCreditLine;
  explainCreditLine: typeof explainCreditLine;
  stripCreditLines: typeof stripCreditLines;
  stripSongHeader: typeof stripSongHeader;
  stripLyrics: typeof stripLyrics;
};

export default lyricsWithoutCredits;
