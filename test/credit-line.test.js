import test from 'node:test';
import assert from 'node:assert/strict';
import creditLinesFixture from './fixtures/credit-lines.json' with { type: 'json' };
import realLyricsFixture from './fixtures/real-lyrics.json' with { type: 'json' };
import defaultExport, {
  createCreditsFilter,
  explainCreditLine,
  isCreditLine,
  resolveRules,
} from '../dist/index.js';

test('all positive fixture lines are detected as credits', () => {
  for (const line of creditLinesFixture.cases) {
    assert.equal(
      isCreditLine(line),
      true,
      `Expected credit line to be stripped: ${JSON.stringify(line)}`
    );
    const explained = explainCreditLine(line);
    assert.equal(explained.matched, true);
    assert.equal(typeof explained.rule, 'string');
    assert.ok(explained.rule.length > 0);
  }
});

test('all negative fixture lines (real lyrics & cues) are preserved', () => {
  for (const line of realLyricsFixture.cases) {
    assert.equal(
      isCreditLine(line),
      false,
      `False positive! Real lyric was stripped: ${JSON.stringify(line)} (rule: ${explainCreditLine(line).rule})`
    );
    const explained = explainCreditLine(line);
    assert.equal(explained.matched, false);
    assert.equal(explained.rule, null);
  }
});

test('handles non-string, BOM, NBSP, and zero-width characters safely', () => {
  assert.equal(isCreditLine(null), false);
  assert.equal(isCreditLine(undefined), false);
  assert.equal(isCreditLine(123), false);
  assert.equal(isCreditLine('   \t  '), false);
  assert.equal(isCreditLine('\ufeff\u200b作词：\u00a0方文山'), true);
});

test('createCreditsFilter supports extraRules without mutating defaultRules', () => {
  const customLine = '声景架构师：张三';
  assert.equal(isCreditLine(customLine), false);

  const custom = createCreditsFilter({
    extraRules: {
      cjkLabels: ['声景架构师'],
    },
  });

  assert.equal(custom.isCreditLine(customLine), true);
  assert.equal(custom.explainCreditLine(customLine).rule, 'label-chain');
  assert.equal(isCreditLine(customLine), false);
});

test('re-exports resolveRules on both named and default exports', () => {
  assert.equal(typeof resolveRules, 'function');
  assert.equal(defaultExport.resolveRules, resolveRules);
  const merged = resolveRules({ extraRules: { cjkLabels: ['自定义职员'] } });
  assert.ok(merged.cjkLabels.includes('自定义职员'));
});

test('strips g/y flags from custom specialPatterns so repeated .test() calls stay stateless', () => {
  const custom = createCreditsFilter({
    extraRules: {
      specialPatterns: [
        /sponsor:\s*acme/gi,
        { id: 'sticky-tag', pattern: '^powered by acme', flags: 'iy' },
      ],
    },
  });

  for (let i = 0; i < 4; i++) {
    assert.equal(custom.isCreditLine('Sponsor: Acme Corp'), true);
    assert.equal(custom.isCreditLine('Powered by Acme'), true);
  }
});

test('requires matching opening/closing bracket pairs when unwrapping or matching bracketed labels', () => {
  assert.equal(explainCreditLine('(作词)').candidate, '作词');
  assert.equal(explainCreditLine('(作词)').rule, 'label-chain');
  assert.equal(isCreditLine('(作词】'), false);
  assert.equal(isCreditLine('（作词)'), false);

  assert.equal(explainCreditLine('(Lyrics by John)').candidate, 'Lyrics by John');
  assert.equal(isCreditLine('(Lyrics by John】'), false);
  assert.equal(isCreditLine('（Lyrics by John)'), false);

  assert.equal(isCreditLine('【制作人】张三'), true);
  assert.equal(isCreditLine('(制作人】张三'), false);
  assert.equal(isCreditLine('（制作人)张三'), false);
});
