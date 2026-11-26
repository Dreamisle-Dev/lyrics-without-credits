import { defaultRules, resolveRules } from './rules.js';
import { compileCreditMatcher } from './credit-line.js';
import { createStripCreditLines } from './strip-lines.js';
import { stripSongHeader } from './song-header.js';

/**
 * 创建一个可自定义规则的歌词清洗实例。
 *
 * @param {object} [options]
 * @param {object} [options.rules] 完整或部分替换默认规则集
 * @param {object} [options.extraRules] 在默认规则基础上追加词条或正则
 */
export function createCreditsFilter(options = {}) {
  const rules = resolveRules(options);
  const { isCreditLine, explainCreditLine } = compileCreditMatcher(rules);
  const stripCreditLines = createStripCreditLines(
    isCreditLine,
    rules.spaceCredits?.wrapConnectors
  );

  function stripLyrics(lines, stripOptions = {}) {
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

export { defaultRules, stripSongHeader };
export const { isCreditLine, explainCreditLine, stripCreditLines, stripLyrics } = defaultFilter;

export default {
  defaultRules,
  createCreditsFilter,
  isCreditLine,
  explainCreditLine,
  stripCreditLines,
  stripSongHeader,
  stripLyrics,
};
