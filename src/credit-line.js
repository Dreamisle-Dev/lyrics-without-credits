// 歌词文件里的制作信息（credits）单行识别引擎。
//
// 本地 LRC 常在开头/结尾写「作词：…」「作曲：…」「赞助：…」「℗ …」等，
// 有些还带时间戳，会混进主歌词、小窗歌词、桌面歌词和任务栏歌词。
// 这里按**整行**剔除，不做行内截断 —— 避免把「作词：…」后面同一行的真实歌词一起删掉。
// 所有规则尽量锚定行首，只有明确的「标签 + 分隔符」、英文 `... by ...` 和
// 版权/赞助/平台整句才会命中，避免误伤正文里出现「作曲」「赞助」等词的歌词。

const MAX_CREDIT_SCAN_LENGTH = 2000;

const EN_SEP_RE = /^(?:\s*(?:[,/&+]|\band\b)\s*|\s+)/i;
const CHAIN_SEP_RE = /^(?:\s*(?:[/／、&＆,，+＋]|及|与|與|\band\b)\s*|\s+和\s+|\s+)/i;
const BARE_WS_RE = /^\s+$/;
const LABEL_PAREN_RE =
  /^\s*(?:[（(][^（）()\r\n]{1,40}[）)]|\[[^\[\]\r\n]{1,40}\]|【[^【】\r\n]{1,40}】)/;
const EN_LABEL_END_RE = /^\s*(?:[:：]|[-–—])/;
const EN_BY_END_RE = /^\s+by\b/i;
const EN_AT_END_RE = /^(?:recorded|mixed|mastered|produced|arranged|engineered|conducted)\s+at\b/i;

// 简写复合标签（如「词/曲/编：张三」「词/曲/编/混：张三」「录/混：李四」），避免单字「编」「混」误伤歌词
const CN_SHORT_COMPOUND_RE =
  /^(?:词|詞|曲|编|編|录|錄)(?:\s*[/／、&＆+＋]\s*(?:词|詞|曲|编|編|录|錄|混|唱|制|製|和|伴|修|配))+\s*(?:[:：]|[-–—｜|=]\s*\S)/;

const LEADING_BULLET_RE = /^[※★☆•·●○◆◇■□▲△▶►]+\s*/;

const BRACKET_PAIRS = new Map([
  ['（', '）'],
  ['(', ')'],
  ['【', '】'],
  ['〖', '〗'],
  ['[', ']'],
  ['「', '」'],
  ['『', '』'],
]);
const OPEN_BRACKETS = new Set(BRACKET_PAIRS.keys());
const CLOSE_BRACKETS = new Set(BRACKET_PAIRS.values());

const LEADING_BRACKET_LABEL_RE =
  /^([（(【\[「『])\s*([^（）()【】\[\]「」『』\r\n]{1,40})\s*([）)】\]」』])\s*(?:[:：\-–—｜|=]\s*)?(\S.*)$/;

const NEVER_MATCH_RE = /$^/;

export const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function uniqueLongestFirst(labels) {
  return [...new Set((labels || []).filter((item) => typeof item === 'string' && item.length > 0))]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
}

// 只去掉包裹整行最外层的成对括号，用来识别「(作词：张三)」「『作词：张三』」这类写法
function unwrapBrackets(text) {
  let cur = text.trim();
  while (cur.length >= 2 && OPEN_BRACKETS.has(cur[0]) && CLOSE_BRACKETS.has(cur[cur.length - 1])) {
    let depth = 0;
    let closesAtEndOnly = true;
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      if (OPEN_BRACKETS.has(ch)) {
        depth++;
      } else if (CLOSE_BRACKETS.has(ch)) {
        depth--;
        if (depth < 0 || (depth === 0 && i < cur.length - 1)) {
          closesAtEndOnly = false;
          break;
        }
      }
    }
    if (!closesAtEndOnly || depth !== 0) break;
    cur = cur.slice(1, -1).trim();
  }
  return cur;
}

function toLowerSet(items) {
  return new Set((items || []).map((item) => String(item).toLowerCase()));
}

/**
 * 编译规则集为可复用的单行识别器。
 */
export function compileCreditMatcher(rules) {
  const cnPattern = uniqueLongestFirst(rules.cjkLabels);
  const enPattern = uniqueLongestFirst(rules.enLabels);
  const cnSuffixPattern = uniqueLongestFirst(rules.zhSuffixes);
  const enSuffixPattern = uniqueLongestFirst(rules.enSuffixes);

  const suffixBranches = [cnSuffixPattern, enSuffixPattern].filter(Boolean);
  const CREDIT_SUFFIX_RE =
    suffixBranches.length > 0 ? new RegExp(`(?:${suffixBranches.join('|')})$`, 'i') : NEVER_MATCH_RE;

  const CN_ONE_LABEL_RE = cnPattern ? new RegExp(`^(?:${cnPattern})`, 'i') : NEVER_MATCH_RE;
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

  const enPlayedPattern = uniqueLongestFirst(rules.spaceCredits?.enPlayedInstruments);
  const EN_PLAYED_RE = enPlayedPattern
    ? new RegExp(`^(?:${enPlayedPattern})\\s+played\\s+by\\b`, 'i')
    : NEVER_MATCH_RE;

  const cnSpacePattern = uniqueLongestFirst(rules.spaceCredits?.cnSpaceLabels);
  const CN_SPACE_CREDIT_RE = cnSpacePattern
    ? new RegExp(`^(?:${cnSpacePattern})\\s+[^\\s:：]`)
    : NEVER_MATCH_RE;

  const cnOrdinalPattern = uniqueLongestFirst(rules.spaceCredits?.cnOrdinalInstruments);
  const CN_ORDINAL_INSTRUMENT_RE = cnOrdinalPattern
    ? new RegExp(`^(?:第[一二三四五六七八九十百零〇0-9]+|首席)\\s*(?:${cnOrdinalPattern})\\s*手?\\s*[:：]`)
    : NEVER_MATCH_RE;

  const emptyOrgPattern = uniqueLongestFirst(rules.spaceCredits?.emptyColonOrgSuffixes);
  const COMPANY_OR_TEAM_EMPTY_TAIL_RE = emptyOrgPattern
    ? new RegExp(`(?:${emptyOrgPattern})$`)
    : NEVER_MATCH_RE;

  const platformPattern = uniqueLongestFirst(rules.platforms?.names);
  const noticeKwPattern = uniqueLongestFirst(rules.platforms?.noticeKeywords);
  const reverseNoticeKwPattern = uniqueLongestFirst(rules.platforms?.reverseNoticeKeywords);

  const LEADING_PLATFORM_TAG_RE = platformPattern
    ? new RegExp(
        `^(?:[『「【〖\\[(（]\\s*(?:${platformPattern})\\s*[』」】〗\\])）]\\s*(?:[-–—:：|｜]\\s*)?|(?:${platformPattern})\\s*[-–—:：|｜]\\s*)`,
        'i'
      )
    : NEVER_MATCH_RE;

  const SPECIAL_RULES = (rules.specialPatterns || []).map((entry) => ({
    id: entry.id || 'custom-pattern',
    re:
      entry instanceof RegExp
        ? entry
        : new RegExp(entry.pattern, typeof entry.flags === 'string' ? entry.flags : ''),
  }));

  if (platformPattern) {
    if (noticeKwPattern) {
      SPECIAL_RULES.push({
        id: 'platform-notice',
        re: new RegExp(
          `(?:${platformPattern})[\\s\\S]{0,160}?(?:${noticeKwPattern})`,
          'i'
        ),
      });
    }
    if (reverseNoticeKwPattern) {
      SPECIAL_RULES.push({
        id: 'platform-notice-reverse',
        re: new RegExp(
          `(?:${reverseNoticeKwPattern})[\\s\\S]{0,160}?(?:${platformPattern})`,
          'i'
        ),
      });
    }
    SPECIAL_RULES.push({
      id: 'platform-only',
      re: new RegExp(
        `^[\\s『「【\\[]*(?:${platformPattern})(?:[·・\\-]\\s*[^』」】\\]\\r\\n]{1,16})?[\\s』」】\\]]*$`,
        'i'
      ),
    });
    SPECIAL_RULES.push({
      id: 'platform-creator',
      re: new RegExp(`^[\\s『「【\\[]*(?:${platformPattern})人[\\s』」】\\]]*$`, 'i'),
    });
  }

  function matchEnLabelChain(candidate, tailRe) {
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

  // 统一确定性扫描中文/混合制作标签链：「作词/作曲：」「制作人-张三」「Publisher / 发行商：XXX」「制作人（Music Producer）：张三」
  function matchLabelChain(candidate) {
    let rest = candidate;
    let tokenCount = 0;
    let hasCn = false;
    let hasEn = false;
    let lastTokenLower = '';
    let lastKind = '';
    let usedBareWs = false;
    let hasTrailingParen = false;

    while (rest.length > 0) {
      let tok = null;
      let kind = '';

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

      // 跳过标签后附带的简短括号说明，如「制作人（Music Producer）：」「制作人(中国)：」
      hasTrailingParen = false;
      const paren = rest.match(LABEL_PAREN_RE);
      if (paren) {
        hasTrailingParen = true;
        rest = rest.slice(paren[0].length);
      }

      // 1. 行尾：只对纯中文无括号、无裸空格串接的标签（如单独一行「作词」「作词/作曲」）生效
      if (/^\s*$/.test(rest)) {
        return hasCn && !hasEn && !usedBareWs && !hasTrailingParen;
      }

      // 2. 冒号（: / ：）：人声/合唱/Rap 提示若冒号后为空（如「合唱：」「rap：」），保留给歌词分段提示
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

      // 3. 备选分隔符（- / – / — / ＝ / ｜ / |）
      const altMatch = rest.match(/^(\s*)([-–—｜|=])/);
      if (altMatch) {
        const leadWs = altMatch[1];
        const sym = altMatch[2];
        const afterSym = rest.slice(altMatch[0].length);
        const hasValue = /\S/.test(afterSym);

        if (hasValue) {
          // 防止把「Music | 音乐」等 ` | ` 双语行当 credits
          if (sym === '|' && leadWs.length > 0 && /^\s/.test(afterSym)) {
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
            // - / – / —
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

      // 4. 尝试继续匹配下一个串联标签
      const sep = rest.match(CHAIN_SEP_RE);
      if (!sep) return false;
      if (BARE_WS_RE.test(sep[0])) usedBareWs = true;
      rest = rest.slice(sep[0].length);
    }

    return false;
  }

  function isEnLabelLine(candidate) {
    return matchEnLabelChain(candidate, EN_LABEL_END_RE);
  }

  function isEnByLine(candidate) {
    return matchEnLabelChain(candidate, EN_BY_END_RE);
  }

  // 「Recorded at…」「Vocals Recorded at…」「Strings Arranged at…」这类没有 by 的信息行。
  // 不收 "… in"：Written in the stars / Mixed in the crowd 都是正常歌词。
  function isEnAtLine(candidate) {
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

  function matchBracketedLabelLine(candidate) {
    const match = candidate.match(LEADING_BRACKET_LABEL_RE);
    if (!match) return false;
    const tag = match[2].trim();
    if (!tag || BRACKET_TAG_CUE_EXCLUDED.has(tag.toLowerCase())) return false;
    const synthetic = `${tag}: ${match[4]}`;
    return (
      matchLabelChain(synthetic) ||
      CN_SHORT_COMPOUND_RE.test(synthetic) ||
      CN_ORDINAL_INSTRUMENT_RE.test(synthetic)
    );
  }

  function hasCreditSuffix(candidate) {
    const match = candidate.match(/^([^：:\r\n]{1,80})[：:](?:\s*(\S.*))?$/);
    if (!match) return false;

    const raw = match[1].trim();
    if (!raw) return false;

    if (!match[2]) {
      return COMPANY_OR_TEAM_EMPTY_TAIL_RE.test(raw);
    }

    const variants = new Set([raw]);
    const noParen = raw.replace(/\s*[（(【\[][^（）()【】\[\]\r\n]*[）)】\]]\s*$/, '').trim();
    if (noParen) variants.add(noParen);

    for (const value of [...variants]) {
      const noSlashEn = value
        .replace(/\s*[/／]\s*[A-Za-z0-9][A-Za-z0-9\s/／&\-().]{0,50}$/, '')
        .trim();
      if (noSlashEn) variants.add(noSlashEn);

      const noConcatEn = value
        .replace(/([\p{sc=Han}])([A-Za-z][A-Za-z0-9\s/／&\-().]{1,50})$/u, '$1')
        .trim();
      if (noConcatEn && noConcatEn !== value) variants.add(noConcatEn);

      const noTrailingLatin = value
        .replace(/\s*[/／]?[A-Za-z0-9]+(?:\s*[/／]\s*[A-Za-z0-9]+)*(?:\(s\))?\s*$/, '')
        .trim();
      if (noTrailingLatin) variants.add(noTrailingLatin);

      const noPluralS = value.replace(/\(s\)\s*$/i, '').trim();
      if (noPluralS) variants.add(noPluralS);
    }

    for (const value of variants) {
      if (value && CREDIT_SUFFIX_RE.test(value)) return true;
    }
    return false;
  }

  function buildCandidates(text) {
    if (typeof text !== 'string') return null;

    // 行首的 // 是部分歌词文件的分隔符；清掉 BOM/零宽控制符，NBSP 转为空格
    const cleaned = text
      .replace(/[\u00a0\u200b\u200c\u200e\u200f\u2060\ufeff\u00ad]/g, (ch) =>
        ch === '\u00a0' ? ' ' : ''
      )
      .replace(/^\/+\s*/, '')
      .trim();
    if (!cleaned) return null;

    const trimmed =
      cleaned.length > MAX_CREDIT_SCAN_LENGTH ? cleaned.slice(0, MAX_CREDIT_SCAN_LENGTH) : cleaned;

    const candidates = [];
    const seen = new Set();
    const pushCandidate = (value) => {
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

  function matchCandidateRule(candidate) {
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
   * 返回一行歌词是否命中制作信息规则，以及命中的规则标识与候选文本。
   */
  function explainCreditLine(text) {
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
   * 判断一行歌词是不是制作信息/版权/赞助等非歌词内容。
   * 只判断整行，不修改行内文本。
   */
  function isCreditLine(text) {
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
