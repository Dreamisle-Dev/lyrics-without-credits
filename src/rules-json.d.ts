declare module '../rules/labels-zh.json' {
  const data: {
    readonly description?: string;
    readonly categories: Record<string, readonly string[]>;
  };
  export default data;
}

declare module '../rules/labels-ja.json' {
  const data: {
    readonly description?: string;
    readonly labels: readonly string[];
  };
  export default data;
}

declare module '../rules/labels-ko.json' {
  const data: {
    readonly description?: string;
    readonly labels: readonly string[];
  };
  export default data;
}

declare module '../rules/labels-en.json' {
  const data: {
    readonly description?: string;
    readonly categories: Record<string, readonly string[]>;
  };
  export default data;
}

declare module '../rules/suffixes-zh.json' {
  const data: {
    readonly description?: string;
    readonly categories: Record<string, readonly string[]>;
  };
  export default data;
}

declare module '../rules/suffixes-en.json' {
  const data: {
    readonly description?: string;
    readonly categories: Record<string, readonly string[]>;
  };
  export default data;
}

declare module '../rules/platforms.json' {
  const data: {
    readonly description?: string;
    readonly names: readonly string[];
    readonly noticeKeywords: readonly string[];
    readonly reverseNoticeKeywords: readonly string[];
  };
  export default data;
}

declare module '../rules/exclusions.json' {
  const data: {
    readonly description?: string;
    readonly emptyColonCue: readonly string[];
    readonly cnAltDelim: readonly string[];
    readonly enPipeEq: readonly string[];
    readonly bracketTagCue: readonly string[];
  };
  export default data;
}

declare module '../rules/space-credits.json' {
  const data: {
    readonly description?: string;
    readonly cnSpaceLabels: readonly string[];
    readonly cnOrdinalInstruments: readonly string[];
    readonly enPlayedInstruments: readonly string[];
    readonly emptyColonOrgSuffixes: readonly string[];
    readonly wrapConnectors: readonly string[];
  };
  export default data;
}

declare module '../rules/special-patterns.json' {
  const data: {
    readonly description?: string;
    readonly patterns: readonly {
      readonly id: string;
      readonly description?: string;
      readonly pattern: string;
      readonly flags?: string;
      readonly examples?: string[];
    }[];
  };
  export default data;
}
