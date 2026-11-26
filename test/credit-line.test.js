import test from 'node:test';
import assert from 'node:assert/strict';
import creditLinesFixture from './fixtures/credit-lines.json' with { type: 'json' };
import realLyricsFixture from './fixtures/real-lyrics.json' with { type: 'json' };
import { createCreditsFilter, explainCreditLine, isCreditLine } from '../src/index.js';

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
