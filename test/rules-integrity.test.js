import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCreditLine } from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rulesDir = path.resolve(__dirname, '../rules');

function readRule(filename) {
  const fullPath = path.join(rulesDir, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function assertCleanUniqueList(list, label, { caseInsensitive = false } = {}) {
  assert.ok(Array.isArray(list), `${label} must be an array`);
  assert.ok(list.length > 0, `${label} must not be empty`);

  const seen = new Set();
  const duplicates = [];

  for (const item of list) {
    assert.equal(typeof item, 'string', `${label} contains non-string entry: ${String(item)}`);
    assert.ok(item.length > 0, `${label} contains empty string`);
    assert.equal(
      item,
      item.trim(),
      `${label} contains entry with leading/trailing whitespace: ${JSON.stringify(item)}`
    );
    const key = caseInsensitive ? item.toLowerCase() : item;
    if (seen.has(key)) {
      duplicates.push(item);
    } else {
      seen.add(key);
    }
  }

  assert.deepEqual(duplicates, [], `${label} contains duplicate entries`);
}

test('categorized label and suffix files are well-formed and duplicate-free', () => {
  for (const [file, ci] of [
    ['labels-zh.json', false],
    ['labels-en.json', true],
    ['suffixes-zh.json', false],
    ['suffixes-en.json', true],
  ]) {
    const data = readRule(file);
    assert.equal(typeof data.description, 'string', `${file} missing description`);
    assert.ok(data.categories && typeof data.categories === 'object', `${file} missing categories`);

    const all = [];
    for (const [cat, items] of Object.entries(data.categories)) {
      assertCleanUniqueList(items, `${file}#${cat}`, { caseInsensitive: ci });
      all.push(...items);
    }
    assertCleanUniqueList(all, `${file} (across all categories)`, { caseInsensitive: ci });
  }
});

test('ja/ko labels, platforms, exclusions, and space-credits are well-formed and duplicate-free', () => {
  assertCleanUniqueList(readRule('labels-ja.json').labels, 'labels-ja.json#labels');
  assertCleanUniqueList(readRule('labels-ko.json').labels, 'labels-ko.json#labels');

  const platforms = readRule('platforms.json');
  assertCleanUniqueList(platforms.names, 'platforms.json#names');
  assertCleanUniqueList(platforms.noticeKeywords, 'platforms.json#noticeKeywords');
  assertCleanUniqueList(platforms.reverseNoticeKeywords, 'platforms.json#reverseNoticeKeywords');

  const exclusions = readRule('exclusions.json');
  assertCleanUniqueList(exclusions.emptyColonCue, 'exclusions.json#emptyColonCue', {
    caseInsensitive: true,
  });
  assertCleanUniqueList(exclusions.cnAltDelim, 'exclusions.json#cnAltDelim', {
    caseInsensitive: true,
  });
  assertCleanUniqueList(exclusions.enPipeEq, 'exclusions.json#enPipeEq', {
    caseInsensitive: true,
  });
  assertCleanUniqueList(exclusions.bracketTagCue, 'exclusions.json#bracketTagCue', {
    caseInsensitive: true,
  });

  const space = readRule('space-credits.json');
  assertCleanUniqueList(space.cnSpaceLabels, 'space-credits.json#cnSpaceLabels');
  assertCleanUniqueList(space.cnOrdinalInstruments, 'space-credits.json#cnOrdinalInstruments');
  assertCleanUniqueList(space.enPlayedInstruments, 'space-credits.json#enPlayedInstruments', {
    caseInsensitive: true,
  });
  assertCleanUniqueList(space.emptyColonOrgSuffixes, 'space-credits.json#emptyColonOrgSuffixes');
  assertCleanUniqueList(space.wrapConnectors, 'space-credits.json#wrapConnectors');
});

test('special-patterns.json entries compile cleanly, have unique ids, and match their own examples', () => {
  const data = readRule('special-patterns.json');
  assert.ok(Array.isArray(data.patterns) && data.patterns.length > 0);

  const ids = new Set();
  for (const entry of data.patterns) {
    assert.equal(typeof entry.id, 'string');
    assert.ok(entry.id.trim().length > 0, 'special pattern missing id');
    assert.ok(!ids.has(entry.id), `duplicate special pattern id: ${entry.id}`);
    ids.add(entry.id);

    assert.equal(typeof entry.pattern, 'string');
    assert.equal(typeof entry.flags, 'string');
    const re = new RegExp(entry.pattern, entry.flags);

    assert.ok(
      Array.isArray(entry.examples) && entry.examples.length > 0,
      `special pattern "${entry.id}" must include at least one example`
    );
    for (const example of entry.examples) {
      assert.ok(
        re.test(example),
        `special pattern "${entry.id}" failed to match its own example: ${JSON.stringify(example)}`
      );
      assert.equal(
        isCreditLine(example),
        true,
        `isCreditLine() failed on special pattern "${entry.id}" example: ${JSON.stringify(example)}`
      );
    }
  }
});

test('adversarial long inputs do not cause catastrophic backtracking (ReDoS guard)', () => {
  const inputs = [
    '制作人 '.repeat(500) + '不是冒号结尾',
    'Produced, Arranged, '.repeat(300) + 'normal lyric',
    '未经'.repeat(300) + '许可'.repeat(300),
    'QQ音乐' + '歌词正文'.repeat(1000),
    '('.repeat(400) + '作词：张三' + ')'.repeat(400),
    'a'.repeat(5000) + ': ' + 'b'.repeat(5000),
  ];

  const start = performance.now();
  for (const input of inputs) {
    isCreditLine(input);
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 200, `Expected <200ms on adversarial inputs, took ${elapsed.toFixed(1)}ms`);
});
