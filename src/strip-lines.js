import { uniqueLongestFirst } from './credit-line.js';

const SLASH_NAME_LIST_RE =
  /^(?:[^\s/、，,。！？!?]{1,14}\s*[/、]\s*){2,}[^\s/、，,。！？!?]{1,14}$/;
const NEVER_MATCH_RE = /$^/;

/**
 * 构建多行制作信息剔除函数。
 *
 * 剔除制作信息行；翻译本身若是 credits（例如同一时间戳的 "Lyrics by …"）也一并清掉，
 * 但不能因为翻译是制作信息就把原文歌词整行删掉。
 * 同时清掉因制作/获奖信息折行而产生的紧邻续行（如空冒号后紧跟的多人名单「A/B/C/D」，
 * 或夹在两条声明之间的「颁发的」等折行连接词）。
 */
export function createStripCreditLines(isCreditLine, wrapConnectors = []) {
  const connectorPattern = uniqueLongestFirst(wrapConnectors);
  const WRAP_CONNECTOR_RE = connectorPattern ? new RegExp(`^(?:${connectorPattern})$`) : NEVER_MATCH_RE;

  return function stripCreditLines(lines) {
    if (!Array.isArray(lines) || lines.length === 0) return [];

    const cleaned = [];
    let prevWasCredit = false;
    let prevWasEmptyColonCredit = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || typeof line !== 'object') continue;

      const nextLine = lines[i + 1];
      const text = typeof line.text === 'string' ? line.text.trim() : '';

      if (isCreditLine(text)) {
        prevWasCredit = true;
        prevWasEmptyColonCredit = /[:：]\s*$/.test(text);
        continue;
      }

      if (prevWasEmptyColonCredit && text && SLASH_NAME_LIST_RE.test(text)) {
        prevWasCredit = true;
        continue;
      }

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

      const hasTranslation = typeof line.translation === 'string' && line.translation.length > 0;
      const translationIsCredit = hasTranslation && isCreditLine(line.translation);

      if (!text && translationIsCredit) continue;

      if (translationIsCredit) {
        if (!text) continue;
        cleaned.push({ ...line, translation: undefined });
        continue;
      }

      if (!text && !hasTranslation) continue;
      cleaned.push(line);
    }

    return cleaned;
  };
}
