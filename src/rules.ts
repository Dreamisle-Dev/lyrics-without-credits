/**
 * 规则加载与合并模块。
 *
 * 从 `rules/*.json` 加载默认规则集并冻结为只读结构 `defaultRules`。
 * 所有规则文件均采用纯 JSON 维护，支持通过 `resolveRules` 进行整体替换或增量追加，
 * 不会修改默认规则对象。
 */

import labelsZh from '../rules/labels-zh.json' with { type: 'json' };
import labelsJa from '../rules/labels-ja.json' with { type: 'json' };
import labelsKo from '../rules/labels-ko.json' with { type: 'json' };
import labelsEn from '../rules/labels-en.json' with { type: 'json' };
import suffixesZh from '../rules/suffixes-zh.json' with { type: 'json' };
import suffixesEn from '../rules/suffixes-en.json' with { type: 'json' };
import platforms from '../rules/platforms.json' with { type: 'json' };
import exclusions from '../rules/exclusions.json' with { type: 'json' };
import spaceCredits from '../rules/space-credits.json' with { type: 'json' };
import specialPatterns from '../rules/special-patterns.json' with { type: 'json' };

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

/** 将按分类组织的对象（`{ category: string[] }`）展平为一维词条数组。 */
function flattenCategories(categories: Record<string, readonly string[]> | null | undefined): string[] {
  if (!categories || typeof categories !== 'object') return [];
  return Object.values(categories).flat();
}

/** 返回 `base` 与 `extra` 拼接后的新数组；未提供追加项时仅浅拷贝 `base`。 */
function mergeList<T>(base: readonly T[] = [], extra: readonly T[] = []): T[] {
  if (!Array.isArray(extra) || extra.length === 0) return [...base];
  return [...base, ...extra];
}

/**
 * 内置默认规则集（只读）。
 *
 * 词表中的简繁体中文均为显式条目，匹配阶段不做自动简繁转换。
 */
export const defaultRules: CreditRules = Object.freeze({
  cjkLabels: Object.freeze([
    ...flattenCategories(labelsZh.categories),
    ...labelsJa.labels,
    ...labelsKo.labels,
  ]),
  enLabels: Object.freeze(flattenCategories(labelsEn.categories)),
  zhSuffixes: Object.freeze(flattenCategories(suffixesZh.categories)),
  enSuffixes: Object.freeze(flattenCategories(suffixesEn.categories)),
  platforms: Object.freeze({
    names: Object.freeze([...platforms.names]),
    noticeKeywords: Object.freeze([...platforms.noticeKeywords]),
    reverseNoticeKeywords: Object.freeze([...platforms.reverseNoticeKeywords]),
  }),
  exclusions: Object.freeze({
    emptyColonCue: Object.freeze([...exclusions.emptyColonCue]),
    cnAltDelim: Object.freeze([...exclusions.cnAltDelim]),
    enPipeEq: Object.freeze([...exclusions.enPipeEq]),
    bracketTagCue: Object.freeze([...exclusions.bracketTagCue]),
  }),
  spaceCredits: Object.freeze({
    cnSpaceLabels: Object.freeze([...spaceCredits.cnSpaceLabels]),
    cnOrdinalInstruments: Object.freeze([...spaceCredits.cnOrdinalInstruments]),
    enPlayedInstruments: Object.freeze([...spaceCredits.enPlayedInstruments]),
    emptyColonOrgSuffixes: Object.freeze([...spaceCredits.emptyColonOrgSuffixes]),
    wrapConnectors: Object.freeze([...spaceCredits.wrapConnectors]),
  }),
  specialPatterns: Object.freeze(specialPatterns.patterns.map((item) => Object.freeze({ ...item }))),
});

/**
 * 基于 `defaultRules` 生成最终生效的规则集（纯函数，不修改入参及 `defaultRules`）。
 *
 * 合并顺序：
 * 1. 若传入 `rules`，按字段覆盖 `defaultRules` 的对应部分（未提供的字段沿用默认值）；
 * 2. 若传入 `extraRules`，在步骤 1 的结果上按数组追加词条或正则规则。
 */
export function resolveRules(options: CreateCreditsFilterOptions = {}): CreditRules {
  const { rules = null, extraRules = null } = options || {};
  const base: CreditRules = rules
    ? {
        cjkLabels: rules.cjkLabels ?? defaultRules.cjkLabels,
        enLabels: rules.enLabels ?? defaultRules.enLabels,
        zhSuffixes: rules.zhSuffixes ?? defaultRules.zhSuffixes,
        enSuffixes: rules.enSuffixes ?? defaultRules.enSuffixes,
        platforms: {
          names: rules.platforms?.names ?? defaultRules.platforms.names,
          noticeKeywords: rules.platforms?.noticeKeywords ?? defaultRules.platforms.noticeKeywords,
          reverseNoticeKeywords:
            rules.platforms?.reverseNoticeKeywords ?? defaultRules.platforms.reverseNoticeKeywords,
        },
        exclusions: {
          emptyColonCue: rules.exclusions?.emptyColonCue ?? defaultRules.exclusions.emptyColonCue,
          cnAltDelim: rules.exclusions?.cnAltDelim ?? defaultRules.exclusions.cnAltDelim,
          enPipeEq: rules.exclusions?.enPipeEq ?? defaultRules.exclusions.enPipeEq,
          bracketTagCue: rules.exclusions?.bracketTagCue ?? defaultRules.exclusions.bracketTagCue,
        },
        spaceCredits: {
          cnSpaceLabels:
            rules.spaceCredits?.cnSpaceLabels ?? defaultRules.spaceCredits.cnSpaceLabels,
          cnOrdinalInstruments:
            rules.spaceCredits?.cnOrdinalInstruments ??
            defaultRules.spaceCredits.cnOrdinalInstruments,
          enPlayedInstruments:
            rules.spaceCredits?.enPlayedInstruments ??
            defaultRules.spaceCredits.enPlayedInstruments,
          emptyColonOrgSuffixes:
            rules.spaceCredits?.emptyColonOrgSuffixes ??
            defaultRules.spaceCredits.emptyColonOrgSuffixes,
          wrapConnectors:
            rules.spaceCredits?.wrapConnectors ?? defaultRules.spaceCredits.wrapConnectors,
        },
        specialPatterns: rules.specialPatterns ?? defaultRules.specialPatterns,
      }
    : defaultRules;

  if (!extraRules) return base;

  return {
    cjkLabels: mergeList(base.cjkLabels, extraRules.cjkLabels),
    enLabels: mergeList(base.enLabels, extraRules.enLabels),
    zhSuffixes: mergeList(base.zhSuffixes, extraRules.zhSuffixes),
    enSuffixes: mergeList(base.enSuffixes, extraRules.enSuffixes),
    platforms: {
      names: mergeList(base.platforms.names, extraRules.platforms?.names),
      noticeKeywords: mergeList(base.platforms.noticeKeywords, extraRules.platforms?.noticeKeywords),
      reverseNoticeKeywords: mergeList(
        base.platforms.reverseNoticeKeywords,
        extraRules.platforms?.reverseNoticeKeywords
      ),
    },
    exclusions: {
      emptyColonCue: mergeList(base.exclusions.emptyColonCue, extraRules.exclusions?.emptyColonCue),
      cnAltDelim: mergeList(base.exclusions.cnAltDelim, extraRules.exclusions?.cnAltDelim),
      enPipeEq: mergeList(base.exclusions.enPipeEq, extraRules.exclusions?.enPipeEq),
      bracketTagCue: mergeList(base.exclusions.bracketTagCue, extraRules.exclusions?.bracketTagCue),
    },
    spaceCredits: {
      cnSpaceLabels: mergeList(
        base.spaceCredits.cnSpaceLabels,
        extraRules.spaceCredits?.cnSpaceLabels
      ),
      cnOrdinalInstruments: mergeList(
        base.spaceCredits.cnOrdinalInstruments,
        extraRules.spaceCredits?.cnOrdinalInstruments
      ),
      enPlayedInstruments: mergeList(
        base.spaceCredits.enPlayedInstruments,
        extraRules.spaceCredits?.enPlayedInstruments
      ),
      emptyColonOrgSuffixes: mergeList(
        base.spaceCredits.emptyColonOrgSuffixes,
        extraRules.spaceCredits?.emptyColonOrgSuffixes
      ),
      wrapConnectors: mergeList(
        base.spaceCredits.wrapConnectors,
        extraRules.spaceCredits?.wrapConnectors
      ),
    },
    specialPatterns: mergeList(base.specialPatterns, extraRules.specialPatterns),
  };
}
