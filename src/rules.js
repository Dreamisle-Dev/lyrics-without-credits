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

function flattenCategories(categories) {
  if (!categories || typeof categories !== 'object') return [];
  return Object.values(categories).flat();
}

function mergeList(base = [], extra = []) {
  if (!Array.isArray(extra) || extra.length === 0) return [...base];
  return [...base, ...extra];
}

export const defaultRules = Object.freeze({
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
 * 将自定义规则合并到基础规则上（返回新对象，不修改 defaultRules）。
 * - `rules`（若传入）整体替换对应字段；
 * - `extraRules`（若传入）追加到已有词表与正则列表。
 */
export function resolveRules({ rules = null, extraRules = null } = {}) {
  const base = rules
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
