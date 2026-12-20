/**
 * lyrics-without-credits 公开入口。
 *
 * 导出默认实例的单行识别、多行清洗、头部剔除函数，以及用于自定义规则集的工厂函数
 * `createCreditsFilter`。
 */

import {
  defaultRules,
  resolveRules,
  type CreateCreditsFilterOptions,
  type CreditRules,
  type PartialCreditRules,
  type SpecialPatternRule,
} from './rules.js';
import { compileCreditMatcher, type ExplainResult } from './credit-line.js';
import { createStripCreditLines, type LyricLine } from './strip-lines.js';
import { stripSongHeader, type SongMetadata, type StripSongHeaderOptions } from './song-header.js';

export type {
  LyricLine,
  SongMetadata,
  SpecialPatternRule,
  CreditRules,
  PartialCreditRules,
  CreateCreditsFilterOptions,
  ExplainResult,
  StripSongHeaderOptions,
};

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

/**
 * 创建独立的歌词清洗实例，不修改内置 `defaultRules`。
 */
export function createCreditsFilter(options: CreateCreditsFilterOptions = {}): CreditsFilter {
  const rules = resolveRules(options);
  const { isCreditLine, explainCreditLine } = compileCreditMatcher(rules);
  const stripCreditLines = createStripCreditLines(
    isCreditLine,
    rules.spaceCredits?.wrapConnectors
  );

  /**
   * 依次执行多行制作信息剔除与（可选的）开头歌名/歌手头部剔除。
   */
  function stripLyrics<T extends LyricLine>(
    lines: readonly T[],
    stripOptions: StripLyricsOptions = {}
  ): T[] {
    const withoutCredits = stripCreditLines(lines);
    const { song = null, metadata = null, scanLines } = stripOptions || {};
    if (!song && !metadata) return withoutCredits;
    return stripSongHeader(withoutCredits, song, metadata, { scanLines });
  }

  return {
    rules,
    isCreditLine,
    explainCreditLine,
    stripCreditLines,
    stripSongHeader,
    stripLyrics,
  };
}

const defaultFilter = createCreditsFilter();

export { defaultRules, resolveRules, stripSongHeader };
export const { isCreditLine, explainCreditLine, stripCreditLines, stripLyrics } = defaultFilter;

const lyricsWithoutCredits = {
  defaultRules,
  resolveRules,
  createCreditsFilter,
  isCreditLine,
  explainCreditLine,
  stripCreditLines,
  stripSongHeader,
  stripLyrics,
};

export default lyricsWithoutCredits;
