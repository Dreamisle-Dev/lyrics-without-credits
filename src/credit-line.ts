/**
 * 单行歌词制作信息（credits）识别引擎。
 *
 * 设计约束：
 * 1. 仅做**整行判定**，不截断或修改行内文本，避免误删与制作信息同行的正文歌词。
 * 2. 绝大多数规则锚定行首，依赖明确的「标签 + 分隔符」、英文 `... by/at ...`、
 *    或语义完整的版权/赞助/平台声明，避免误伤正文中出现「作曲」「赞助」等词的歌词。
 * 3. 多标签串联与括号解包均采用确定性线性扫描，并对单行扫描长度设上限，
 *    防止恶意或异常超长输入引发正则回溯（ReDoS）。
 */

import type { CreditRules } from './rules.js';

export interface ExplainResult {
  matched: boolean;
  rule: string | null;
  candidate: string | null;
}

export interface CreditMatcher {
  isCreditLine(text: string): boolean;
  explainCreditLine(text: string): ExplainResult;
}

/** 单行最大扫描字符数；超出部分截断，避免异常超长行放大正则开销。 */
const MAX_CREDIT_SCAN_LENGTH = 2000;

/** 英文标签链之间的连接符（逗号、斜杠、&、+、and 或空白）。 */
const EN_SEP_RE = /^(?:\s*(?:[,/&+]|\band\b)\s*|\s+)/i;

/** 中英混合标签链之间的连接符。单个「和」要求两侧有空白，避免截断词内汉字。 */
const CHAIN_SEP_RE = /^(?:\s*(?:[/／、&＆,，+＋]|及|与|與|\band\b)\s*|\s+和\s+|\s+)/i;
const BARE_WS_RE = /^\s+$/;

/** 标签后附带的简短括号说明，如 `制作人（Music Producer）：`、`制作人(中国)：`。 */
const LABEL_PAREN_RE =
  /^\s*(?:[（(][^（）()\r\n]{1,40}[）)]|\[[^\[\]\r\n]{1,40}\]|【[^【】\r\n]{1,40}】)/;

const EN_LABEL_END_RE = /^\s*(?:[:：]|[-–—])/;
const EN_BY_END_RE = /^\s+by\b/i;

/**
 * 英文 `... at` 制作信息尾段。
 * 故意不匹配 `... in`，以免误删 `Written in the stars`、`Mixed in the crowd` 等正常歌词。
 */
const EN_AT_END_RE = /^(?:recorded|mixed|mastered|produced|arranged|engineered|conducted)\s+at\b/i;

/**
 * 中文单字简写复合标签，如 `词/曲/编：张三`、`词/曲/编/混：张三`、`录/混：李四`。
 * 要求至少包含两个由分隔符连接的简写字，避免单独的「编」「混」误伤正文歌词。
 */
const CN_SHORT_COMPOUND_RE =
  /^(?:词|詞|曲|编|編|录|錄)(?:\s*[/／、&＆+＋]\s*(?:词|詞|曲|编|編|录|錄|混|唱|制|製|和|伴|修|配))+\s*(?:[:：]|[-–—｜|=]\s*\S)/;

/** 行首装饰性项目符号前缀（如 `※`、`★`、`•`），用于生成去前缀候选文本。 */
const LEADING_BULLET_RE = /^[※★☆•·●○◆◇■□▲△▶►]+\s*/;

const BRACKET_PAIRS = new Map<string, string>([
  ['（', '）'],
  ['(', ')'],
  ['【', '】'],
  ['〖', '〗'],
  ['[', ']'],
  ['「', '」'],
  ['『', '』'],
]);
const CLOSE_BRACKETS = new Set<string>(BRACKET_PAIRS.values());

/** 行首括号包裹的标签结构，如 `【制作人】张三`、`「发行商」华纳唱片`、`[Producer] John Doe`。 */
const LEADING_BRACKET_LABEL_RE =
  /^([（(【\[「『])\s*([^（）()【】\[\]「」『』\r\n]{1,40})\s*([）)】\]」』])\s*(?:[:：\-–—｜|=]\s*)?(\S.*)$/;

/** 当某个可选规则词表为空时使用的永不匹配占位正则。 */
const NEVER_MATCH_RE = /$^/;

/** 转义正则元字符，供动态拼接字面量词表使用。 */
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 去重并按长度降序拼接正则分支。
 * 长度降序可确保较长复合词（如 `音乐制作人`）优先于短前缀（如 `音乐`、`制作`）被匹配。
 */
export function uniqueLongestFirst(labels?: readonly string[]): string {
  return [...new Set((labels || []).filter((item) => typeof item === 'string' && item.length > 0))]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
}

/**
 * 剥离包裹整行最外层的成对括号，用于识别 `(作词：张三)`、`『作曲：李四』` 等写法。
 * 仅当开括号在字符串最末尾闭合时才解包，避免破坏 `(A) ... (B)` 这类多段结构。
 */
function unwrapBrackets(text: string): string {
  let cur = text.trim();
  while (cur.length >= 2 && BRACKET_PAIRS.get(cur[0]) === cur[cur.length - 1]) {
    const stack: string[] = [];
    let closesAtEndOnly = true;
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      const expectedClose = BRACKET_PAIRS.get(ch);
      if (expectedClose) {
        stack.push(expectedClose);
      } else if (CLOSE_BRACKETS.has(ch)) {
        if (stack.length === 0 || stack[stack.length - 1] !== ch) {
          closesAtEndOnly = false;
          break;
        }
        stack.pop();
        if (stack.length === 0 && i < cur.length - 1) {
          closesAtEndOnly = false;
          break;
        }
      }
    }
    if (!closesAtEndOnly || stack.length !== 0) break;
    cur = cur.slice(1, -1).trim();
  }
  return cur;
}

function toLowerSet(items?: readonly string[]): Set<string> {
  return new Set((items || []).map((item) => String(item).toLowerCase()));
}

/**
 * 将规则集预编译为可复用的单行识别器。
 */
export function compileCreditMatcher(rules: CreditRules): CreditMatcher {
  const cnPattern = uniqueLongestFirst(rules.cjkLabels);
  const enPattern = uniqueLongestFirst(rules.enLabels);
  const cnSuffixPattern = uniqueLongestFirst(rules.zhSuffixes);
  const enSuffixPattern = uniqueLongestFirst(rules.enSuffixes);

  // 冒号前缀的词尾后缀匹配：只锚定结尾而非任意包含，避免误伤「制作一个梦：…」「人声鼎沸：…」。
  const suffixBranches = [cnSuffixPattern, enSuffixPattern].filter(Boolean);
  const CREDIT_SUFFIX_RE =
    suffixBranches.length > 0 ? new RegExp(`(?:${suffixBranches.join('|')})$`, 'i') : NEVER_MATCH_RE;

  const CN_ONE_LABEL_RE = cnPattern ? new RegExp(`^(?:${cnPattern})`, 'i') : NEVER_MATCH_RE;
  // 英文标签要求后接合法边界字符，防止把 `Music` 误匹配为 `Musician` 的前缀。
  const EN_ONE_LABEL_RE = enPattern
    ? new RegExp(
        `^(?:${enPattern})(?:\\(s\\))?(?=$|[\\s,:/&+：\\-–—|｜=（）()【】\\[\\]])`,
        'i'
      )
    : NEVER_MATCH_RE;

  const EMPTY_COLON_CUE_EXCLUDED = toLowerSet(rules.exclusions?.emptyColonCue);
  const CN_ALT_DELIM_EXCLUDED = toLowerSet(rules.exclusions?.cnAltDelim);
  const EN_PIPE_EQ_EXCLUDED = toLowerSet(rules.exclusions?.enPipeEq);
  const BRACKET_TAG_CUE_EXCLUDED = toLowerSet(rules.exclusions?.bracketTagCue);

  // 仅接受「明确乐器 + played by」，避免误删 `Played by the rules of love` 等歌词。
  const enPlayedPattern = uniqueLongestFirst(rules.spaceCredits?.enPlayedInstruments);
  const EN_PLAYED_RE = enPlayedPattern
    ? new RegExp(`^(?:${enPlayedPattern})\\s+played\\s+by\\b`, 'i')
    : NEVER_MATCH_RE;

  // 无冒号空格分隔（如 `编曲 李宗锦`）：仅开放高置信词表，避开「制作 一个梦」「演唱 一首歌」等正文。
  const cnSpacePattern = uniqueLongestFirst(rules.spaceCredits?.cnSpaceLabels);
  const CN_SPACE_CREDIT_RE = cnSpacePattern
    ? new RegExp(`^(?:${cnSpacePattern})\\s+[^\\s:：]`)
    : NEVER_MATCH_RE;

  // 序数乐手/声部标签（如 `第一吉他手：…`、`首席小提琴：…`），限定在枚举词表内避免误伤「第一次牵手：…」。
  const cnOrdinalPattern = uniqueLongestFirst(rules.spaceCredits?.cnOrdinalInstruments);
  const CN_ORDINAL_INSTRUMENT_RE = cnOrdinalPattern
    ? new RegExp(`^(?:第[一二三四五六七八九十百零〇0-9]+|首席)\\s*(?:${cnOrdinalPattern})\\s*手?\\s*[:：]`)
    : NEVER_MATCH_RE;

  // 冒号后为空时，仅在前缀以公司/团队/工作室等机构词结尾时视为续行表头（如 `某某有限公司：`）。
  const emptyOrgPattern = uniqueLongestFirst(rules.spaceCredits?.emptyColonOrgSuffixes);
  const COMPANY_OR_TEAM_EMPTY_TAIL_RE = emptyOrgPattern
    ? new RegExp(`(?:${emptyOrgPattern})$`)
    : NEVER_MATCH_RE;

  const platformPattern = uniqueLongestFirst(rules.platforms?.names);
  const noticeKwPattern = uniqueLongestFirst(rules.platforms?.noticeKeywords);
  const reverseNoticeKwPattern = uniqueLongestFirst(rules.platforms?.reverseNoticeKeywords);

  // 行首平台角标前缀（如 `[QQ音乐] 作词：张三`、`QQ音乐 - 作曲：李四`），剥离后作为额外候选继续判定。
  const LEADING_PLATFORM_TAG_RE = platformPattern
    ? new RegExp(
        `^(?:[『「【〖\\[(（]\\s*(?:${platformPattern})\\s*[』」】〗\\])）]\\s*(?:[-–—:：|｜]\\s*)?|(?:${platformPattern})\\s*[-–—:：|｜]\\s*)`,
        'i'
      )
    : NEVER_MATCH_RE;

  // 整句级正则：由 special-patterns.json 静态规则与 platforms.json 动态生成的 4 条平台声明规则组成。
  // 编译时剥离 g/y 标志，避免 .test() 因有状态 lastIndex 产生交替漏判。
  const SPECIAL_RULES: Array<{ id: string; re: RegExp }> = (rules.specialPatterns || []).map(
    (entry) => ({
      id: ('id' in entry && typeof entry.id === 'string' && entry.id) || 'custom-pattern',
      re:
        entry instanceof RegExp
          ? new RegExp(entry.source, entry.flags.replace(/[gy]/g, ''))
          : new RegExp(
              entry.pattern,
              typeof entry.flags === 'string' ? entry.flags.replace(/[gy]/g, '') : ''
            ),
    })
  );

  if (platformPattern) {
    if (noticeKwPattern) {
      // 平台名在前、声明动词/关键词在后（允许前方附带歌名，不锚定行首，间隙限 160 字符）。
      SPECIAL_RULES.push({
        id: 'platform-notice',
        re: new RegExp(
          `(?:${platformPattern})[\\s\\S]{0,160}?(?:${noticeKwPattern})`,
          'i'
        ),
      });
    }
    if (reverseNoticeKwPattern) {
      // 反向语序，如「本翻译作品著作权归QQ音乐所有」。
      SPECIAL_RULES.push({
        id: 'platform-notice-reverse',
        re: new RegExp(
          `(?:${reverseNoticeKwPattern})[\\s\\S]{0,160}?(?:${platformPattern})`,
          'i'
        ),
      });
    }
    // 仅含平台名或平台子品牌名的独立行，如 `【QQ音乐】`、`「腾讯音乐·正音乐」`。
    SPECIAL_RULES.push({
      id: 'platform-only',
      re: new RegExp(
        `^[\\s『「【\\[]*(?:${platformPattern})(?:[·・\\-]\\s*[^』」】\\]\\r\\n]{1,16})?[\\s』」】\\]]*$`,
        'i'
      ),
    });
    // 平台创作者徽章行，如 `酷狗音乐人`、`QQ音乐人`。
    SPECIAL_RULES.push({
      id: 'platform-creator',
      re: new RegExp(`^[\\s『「【\\[]*(?:${platformPattern})人[\\s』」】\\]]*$`, 'i'),
    });
  }

  /**
   * 逐段推进匹配英文标签链，直到遇到指定的结束模式 `tailRe`（如 `:`、`-` 或 `by`）。
   * 例如 `Produced, Arranged and Mixed by ...`、`Executive Producer: ...`。
   */
  function matchEnLabelChain(candidate: string, tailRe: RegExp): boolean {
    const first = candidate.match(EN_ONE_LABEL_RE);
    if (!first) return false;
    let rest = candidate.slice(first[0].length);

    while (rest.length > 0) {
      if (tailRe.test(rest)) return true;
      const sep = rest.match(EN_SEP_RE);
      if (!sep) return false;
      const afterSep = rest.slice(sep[0].length);
      const next = afterSep.match(EN_ONE_LABEL_RE);
      if (!next) return false;
      rest = afterSep.slice(next[0].length);
    }
    return false;
  }

  /**
   * 确定性扫描中文及中英混合标签链：
   * 支持 `作词/作曲：张三`、`制作人（Music Producer）：张三`、`Publisher / 发行商：XXX`、
   * `制作人-张三` 等格式，并对空冒号分段提示与易歧义非冒号分隔符执行排除检查。
   */
  function matchLabelChain(candidate: string): boolean {
    let rest = candidate;
    let tokenCount = 0;
    let hasCn = false;
    let hasEn = false;
    let lastTokenLower = '';
    let lastKind: '' | 'cn' | 'en' = '';
    let usedBareWs = false;
    let hasTrailingParen = false;

    while (rest.length > 0) {
      let tok: string | null = null;
      let kind: '' | 'cn' | 'en' = '';

      // 同时尝试 CJK 与英文前缀匹配，取匹配更长者，避免混合写法下的前缀截断。
      const cnMatch = rest.match(CN_ONE_LABEL_RE);
      const enMatch = rest.match(EN_ONE_LABEL_RE);
      if (cnMatch && (!enMatch || cnMatch[0].length >= enMatch[0].length)) {
        tok = cnMatch[0];
        kind = 'cn';
        hasCn = true;
      } else if (enMatch) {
        tok = enMatch[0];
        kind = 'en';
        hasEn = true;
      } else {
        return false;
      }

      tokenCount++;
      lastTokenLower = tok.toLowerCase();
      lastKind = kind;
      rest = rest.slice(tok.length);

      // 跳过紧随标签的简短括号注释（如 `制作人（Music Producer）`）。
      hasTrailingParen = false;
      const paren = rest.match(LABEL_PAREN_RE);
      if (paren) {
        hasTrailingParen = true;
        rest = rest.slice(paren[0].length);
      }

      // 结束条件 1：到达行尾。仅对纯 CJK、无括号注释且未用裸空格串联的标签生效（如独立一行「作词」「作词/作曲」）。
      if (/^\s*$/.test(rest)) {
        return hasCn && !hasEn && !usedBareWs && !hasTrailingParen;
      }

      // 结束条件 2：遇到冒号。若为单个声部/说唱分段提示且冒号后为空（如 `合唱：`、`Rap：`），保留为歌词 cue。
      if (/^\s*[:：]/.test(rest)) {
        if (
          tokenCount === 1 &&
          EMPTY_COLON_CUE_EXCLUDED.has(lastTokenLower) &&
          /^\s*[:：]\s*$/.test(rest)
        ) {
          return false;
        }
        return true;
      }

      // 结束条件 3：遇到非冒号分隔符（- / – / — / ｜ / | / =），且其后存在非空内容。
      const altMatch = rest.match(/^(\s*)([-–—｜|=])/);
      if (altMatch) {
        const leadWs = altMatch[1];
        const sym = altMatch[2];
        const afterSym = rest.slice(altMatch[0].length);
        const hasValue = /\S/.test(afterSym);

        if (hasValue) {
          if (sym === '|' && leadWs.length > 0 && /^\s/.test(afterSym)) {
            // ` | ` 常见于同行双语歌词（如 `Music | 音乐`），仅在非排除单个中文标签时放行。
            if (hasCn && !hasEn && tokenCount === 1 && !CN_ALT_DELIM_EXCLUDED.has(lastTokenLower)) {
              return true;
            }
          } else if (sym === '=' || sym === '｜' || sym === '|') {
            const singleCnExcluded =
              tokenCount === 1 && lastKind === 'cn' && CN_ALT_DELIM_EXCLUDED.has(lastTokenLower);
            const singleEnExcluded =
              tokenCount === 1 && lastKind === 'en' && EN_PIPE_EQ_EXCLUDED.has(lastTokenLower);
            if (!singleCnExcluded && !singleEnExcluded) return true;
          } else {
            // 连字符/破折号分隔（- / – / —）
            if (hasEn && !hasCn) return true;
            if (
              !(
                tokenCount === 1 &&
                lastKind === 'cn' &&
                CN_ALT_DELIM_EXCLUDED.has(lastTokenLower)
              )
            ) {
              return true;
            }
          }
        }
      }

      // 尚未到达分隔符：继续尝试消费标签间连接符并扫描下一标签。
      const sep = rest.match(CHAIN_SEP_RE);
      if (!sep) return false;
      if (BARE_WS_RE.test(sep[0])) usedBareWs = true;
      rest = rest.slice(sep[0].length);
    }

    return false;
  }

  function isEnLabelLine(candidate: string): boolean {
    return matchEnLabelChain(candidate, EN_LABEL_END_RE);
  }

  function isEnByLine(candidate: string): boolean {
    return matchEnLabelChain(candidate, EN_BY_END_RE);
  }

  /**
   * 匹配无 `by` 的英文录音/制作地点行（如 `Recorded at ...`、`Vocals Recorded at ...`）。
   * 允许前缀串联已知英文标签。
   */
  function isEnAtLine(candidate: string): boolean {
    let rest = candidate;
    while (rest.length > 0) {
      if (EN_AT_END_RE.test(rest)) return true;
      const tok = rest.match(EN_ONE_LABEL_RE);
      if (!tok) return false;
      const afterTok = rest.slice(tok[0].length);
      const sep = afterTok.match(EN_SEP_RE);
      if (!sep) return false;
      rest = afterTok.slice(sep[0].length);
    }
    return false;
  }

  /**
   * 识别行首括号标签（如 `【制作人】张三`、`[Producer] John Doe`）。
   * 排除 `【合唱】`、`（旁白）`、`[Chorus]`、`(Guitar)` 等常见演唱/配器提示；
   * 其余标签改写为 `<tag>: <value>` 复用主标签规则判定。
   */
  function matchBracketedLabelLine(candidate: string): boolean {
    const match = candidate.match(LEADING_BRACKET_LABEL_RE);
    if (!match) return false;
    if (BRACKET_PAIRS.get(match[1]) !== match[3]) return false;
    const tag = match[2].trim();
    if (!tag || BRACKET_TAG_CUE_EXCLUDED.has(tag.toLowerCase())) return false;
    const synthetic = `${tag}: ${match[4]}`;
    return (
      matchLabelChain(synthetic) ||
      CN_SHORT_COMPOUND_RE.test(synthetic) ||
      CN_ORDINAL_INSTRUMENT_RE.test(synthetic)
    );
  }

  /**
   * 识别带修饰前缀的「<前缀>：<名单>」结构（如 `母带后期处理录音室：...`、`人声录音棚A：...`）。
   * 通过剥离尾部括号、斜杠英文翻译、紧贴英文译名、尾缀字母编号和 `(s)` 生成前缀变体，
   * 仅检查变体末尾是否命中制作/版权后缀词表。
   */
  function hasCreditSuffix(candidate: string): boolean {
    const match = candidate.match(/^([^：:\r\n]{1,80})[：:](?:\s*(\S.*))?$/);
    if (!match) return false;

    const raw = match[1].trim();
    if (!raw) return false;

    // 冒号后无内容时收紧为机构/团队/工作室结尾，避免误伤空冒号歌词行。
    if (!match[2]) {
      return COMPANY_OR_TEAM_EMPTY_TAIL_RE.test(raw);
    }

    const variants = new Set<string>([raw]);
    const noParen = raw.replace(/\s*[（(【\[][^（）()【】\[\]\r\n]*[）)】\]]\s*$/, '').trim();
    if (noParen) variants.add(noParen);

    for (const value of [...variants]) {
      // 如 `制作人 / Music Producer` -> `制作人`
      const noSlashEn = value
        .replace(/\s*[/／]\s*[A-Za-z0-9][A-Za-z0-9\s/／&\-().]{0,50}$/, '')
        .trim();
      if (noSlashEn) variants.add(noSlashEn);

      // 如 `制作公司Manufacturing company` -> `制作公司`
      const noConcatEn = value
        .replace(/([\p{sc=Han}])([A-Za-z][A-Za-z0-9\s/／&\-().]{1,50})$/u, '$1')
        .trim();
      if (noConcatEn && noConcatEn !== value) variants.add(noConcatEn);

      // 如 `人声录音棚A`、`吉他1/2` -> `人声录音棚`、`吉他`
      const noTrailingLatin = value
        .replace(/\s*[/／]?[A-Za-z0-9]+(?:\s*[/／]\s*[A-Za-z0-9]+)*(?:\(s\))?\s*$/, '')
        .trim();
      if (noTrailingLatin) variants.add(noTrailingLatin);

      // 如 `Producer(s)` -> `Producer`
      const noPluralS = value.replace(/\(s\)\s*$/i, '').trim();
      if (noPluralS) variants.add(noPluralS);
    }

    for (const value of variants) {
      if (value && CREDIT_SUFFIX_RE.test(value)) return true;
    }
    return false;
  }

  /**
   * 清洗不可见字符并生成去重后的候选文本列表（原文、去外层成对括号、去行首符号、去平台角标）。
   */
  function buildCandidates(text: string): string[] | null {
    if (typeof text !== 'string') return null;

    // 将 NBSP 规整为普通空格，清除 BOM 与常见零宽控制符，去掉部分 LRC 行首的 `//` 占位前缀。
    const cleaned = text
      .replace(/[\u00a0\u200b\u200c\u200e\u200f\u2060\ufeff\u00ad]/g, (ch) =>
        ch === '\u00a0' ? ' ' : ''
      )
      .replace(/^\/+\s*/, '')
      .trim();
    if (!cleaned) return null;

    const trimmed =
      cleaned.length > MAX_CREDIT_SCAN_LENGTH ? cleaned.slice(0, MAX_CREDIT_SCAN_LENGTH) : cleaned;

    const candidates: string[] = [];
    const seen = new Set<string>();
    const pushCandidate = (value: string): void => {
      const v = value.trim();
      if (v && !seen.has(v)) {
        seen.add(v);
        candidates.push(v);
      }
    };

    pushCandidate(trimmed);
    const unwrapped = unwrapBrackets(trimmed);
    if (unwrapped !== trimmed) pushCandidate(unwrapped);

    for (const base of [...candidates]) {
      const noBullet = base.replace(LEADING_BULLET_RE, '');
      if (noBullet !== base) pushCandidate(noBullet);
      const noPlatform = noBullet.replace(LEADING_PLATFORM_TAG_RE, '');
      if (noPlatform !== noBullet) pushCandidate(noPlatform);
    }

    return candidates;
  }

  /** 按优先级依次检验单条候选文本，命中时返回规则标识，否则返回 `null`。 */
  function matchCandidateRule(candidate: string): string | null {
    for (const item of SPECIAL_RULES) {
      if (item.re.test(candidate)) return `special:${item.id}`;
    }
    if (matchLabelChain(candidate)) return 'label-chain';
    if (CN_SHORT_COMPOUND_RE.test(candidate)) return 'cn-short-compound';
    if (isEnLabelLine(candidate)) return 'en-label';
    if (isEnByLine(candidate)) return 'en-by';
    if (isEnAtLine(candidate)) return 'en-at';
    if (EN_PLAYED_RE.test(candidate)) return 'en-played-by';
    if (CN_ORDINAL_INSTRUMENT_RE.test(candidate)) return 'cn-ordinal-instrument';
    if (CN_SPACE_CREDIT_RE.test(candidate)) return 'cn-space-credit';
    if (matchBracketedLabelLine(candidate)) return 'bracketed-label';
    if (hasCreditSuffix(candidate)) return 'credit-suffix';
    return null;
  }

  /**
   * 诊断单行文本是否命中制作信息规则，并返回命中的规则标识与对应候选文本。
   */
  function explainCreditLine(text: string): ExplainResult {
    const candidates = buildCandidates(text);
    if (!candidates) return { matched: false, rule: null, candidate: null };

    for (const candidate of candidates) {
      const rule = matchCandidateRule(candidate);
      if (rule) {
        return { matched: true, rule, candidate };
      }
    }
    return { matched: false, rule: null, candidate: null };
  }

  /**
   * 判断单行文本是否为制作信息、版权声明、赞助信息或平台公告等非歌词内容。
   */
  function isCreditLine(text: string): boolean {
    const candidates = buildCandidates(text);
    if (!candidates) return false;

    for (const candidate of candidates) {
      if (matchCandidateRule(candidate) !== null) return true;
    }
    return false;
  }

  return {
    isCreditLine,
    explainCreditLine,
  };
}
