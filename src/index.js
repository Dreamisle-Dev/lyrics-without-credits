/**
 * lyrics-without-credits 公开入口。
 *
 * 导出默认实例的单行识别、多行清洗、头部剔除函数，以及用于自定义规则集的工厂函数
 * `createCreditsFilter`。
 */

import { defaultRules, resolveRules } from './rules.js';
import { compileCreditMatcher } from './credit-line.js';
import { createStripCreditLines } from './strip-lines.js';
import { stripSongHeader } from './song-header.js';

/**
 * 创建独立的歌词清洗实例，不修改内置 `defaultRules`。
 *
 * @param {object} [options]
 * @param {object} [options.rules] 覆盖默认规则集的全部或部分字段
 * @param {object} [options.extraRules] 在基础规则集上追加词条或正则规则
 */
export function createCreditsFilter(options = {}) {
  const rules = resolveRules(options);
  const { isCreditLine, explainCreditLine } = compileCreditMatcher(rules);
  const stripCreditLines = createStripCreditLines(
    isCreditLine,
    rules.spaceCredits?.wrapConnectors
  );

  /**
   * 依次执行多行制作信息剔除与（可选的）开头歌名/歌手头部剔除。
   *
   * @template {{ text?: string, translation?: string }} T
   * @param {readonly T[]} lines
   * @param {{ song?: object | null, metadata?: object | null, scanLines?: number }} [stripOptions]
   * @returns {T[]}
   */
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

export { defaultRules, resolveRules, stripSongHeader };
export const { isCreditLine, explainCreditLine, stripCreditLines, stripLyrics } = defaultFilter;

export default {
  defaultRules,
  resolveRules,
  createCreditsFilter,
  isCreditLine,
  explainCreditLine,
  stripCreditLines,
  stripSongHeader,
  stripLyrics,
};
