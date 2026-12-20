/**
 * 多行上下文制作信息清洗模块。
 *
 * 在单行识别（`isCreditLine`）之上处理跨行上下文：
 * 1. 空冒号制作行后紧跟的多人斜杠/顿号名单（如 `某某有限公司：` 后的 `张三/李四/王五`）；
 * 2. 夹在两条制作/获奖声明之间的折行连接词（如 `颁发的`、`推出的`）；
 * 3. 双语歌词中仅 `translation` 为制作信息的情况：只清空 `translation` 字段，保留原文行，
 *    且不原地修改调用方传入的行对象。
 */

import { uniqueLongestFirst } from './credit-line.js';

export interface LyricLine {
  text: string;
  translation?: string;
  time?: number;
  isStatic?: boolean;
  [key: string]: unknown;
}

/** 匹配至少 3 项、由 `/` 或 `、` 分隔的短人名/机构名列表（不含句末标点与空白）。 */
const SLASH_NAME_LIST_RE =
  /^(?:[^\s/、，,。！？!?]{1,14}\s*[/、]\s*){2,}[^\s/、，,。！？!?]{1,14}$/;
const NEVER_MATCH_RE = /$^/;

/**
 * 构建绑定到指定 `isCreditLine` 与折行连接词表的 `stripCreditLines` 函数。
 */
export function createStripCreditLines(
  isCreditLine: (text: string) => boolean,
  wrapConnectors: readonly string[] = []
): <T extends LyricLine>(lines: readonly T[]) => T[] {
  const connectorPattern = uniqueLongestFirst(wrapConnectors);
  const WRAP_CONNECTOR_RE = connectorPattern
    ? new RegExp(`^(?:${connectorPattern})$`)
    : NEVER_MATCH_RE;

  /**
   * 过滤歌词行数组中的制作信息及其关联续行。
   * 输入行对象上的附加字段（如 `time`、`words`、`isStatic`）会被原样保留。
   */
  return function stripCreditLines<T extends LyricLine>(lines: readonly T[]): T[] {
    if (!Array.isArray(lines) || lines.length === 0) return [];

    const cleaned: T[] = [];
    let prevWasCredit = false;
    let prevWasEmptyColonCredit = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || typeof line !== 'object') continue;

      const nextLine = lines[i + 1];
      const text = typeof line.text === 'string' ? line.text.trim() : '';

      // 1. 原文行本身命中制作信息：整行剔除，并记录是否以空冒号结尾以便识别后续名单行。
      if (isCreditLine(text)) {
        prevWasCredit = true;
        prevWasEmptyColonCredit = /[:：]\s*$/.test(text);
        continue;
      }

      // 2. 紧跟在空冒号制作行后的多人名单续行（如 `张三/李四/王五`）。
      if (prevWasEmptyColonCredit && text && SLASH_NAME_LIST_RE.test(text)) {
        prevWasCredit = true;
        continue;
      }

      // 3. 夹在两条制作/获奖声明之间的单行连接词（前后均须为制作信息行，避免误删正文）。
      if (
        prevWasCredit &&
        text &&
        WRAP_CONNECTOR_RE.test(text) &&
        nextLine &&
        typeof nextLine.text === 'string' &&
        isCreditLine(nextLine.text)
      ) {
        prevWasCredit = true;
        prevWasEmptyColonCredit = false;
        continue;
      }

      prevWasCredit = false;
      prevWasEmptyColonCredit = false;

      const translation = typeof line.translation === 'string' ? line.translation : '';
      const hasTranslation = translation.trim().length > 0;
      const translationIsCredit = hasTranslation && isCreditLine(translation);

      // 4. 仅有译文且译文为制作信息时丢弃整行；有原文时仅剥离译文，不修改原对象。
      if (!text && translationIsCredit) continue;

      if (translationIsCredit) {
        cleaned.push({ ...line, translation: undefined } as T);
        continue;
      }

      if (!text && !hasTranslation) continue;
      cleaned.push(line);
    }

    return cleaned;
  };
}
