import test from 'node:test';
import assert from 'node:assert/strict';
import { stripCreditLines } from '../dist/index.js';

test('strips standalone credit lines and preserves real lyrics with metadata fields', () => {
  const input = [
    { time: 0, text: '作词：方文山' },
    { time: 500, text: '作曲：周杰伦' },
    { time: 1000, text: '素胚勾勒出青花笔锋浓转淡', words: [{ time: 1000, text: '素' }] },
  ];

  const output = stripCreditLines(input);
  assert.deepEqual(output, [
    { time: 1000, text: '素胚勾勒出青花笔锋浓转淡', words: [{ time: 1000, text: '素' }] },
  ]);
});

test('strips wrapped slash/enumeration name lists immediately after empty-colon credit', () => {
  const input = [
    { time: 0, text: '某某文化有限公司：' },
    { time: 100, text: '张三/李四/王五' },
    { time: 200, text: '赵六、钱七、孙八' },
    { time: 1000, text: '第一句歌词' },
  ];

  const output = stripCreditLines(input);
  assert.deepEqual(output, [{ time: 1000, text: '第一句歌词' }]);
});

test('does not strip slash name lists when not preceded by empty-colon credit', () => {
  const input = [
    { time: 0, text: '第一句歌词' },
    { time: 500, text: '春夏/秋冬/日夜' },
  ];

  const output = stripCreditLines(input);
  assert.deepEqual(output, input);
});

test('strips wrap connector sandwiched between two credit lines, but keeps it before real lyrics', () => {
  const stripped = stripCreditLines([
    { time: 0, text: '歌曲于2024年荣获' },
    { time: 100, text: '颁发的' },
    { time: 200, text: '《优秀网络视听作品》' },
    { time: 1000, text: '真实歌词' },
  ]);
  assert.deepEqual(stripped, [{ time: 1000, text: '真实歌词' }]);

  const preserved = stripCreditLines([
    { time: 0, text: '作词：张三' },
    { time: 100, text: '颁发的' },
    { time: 200, text: '这句是普通歌词' },
  ]);
  assert.deepEqual(preserved, [
    { time: 100, text: '颁发的' },
    { time: 200, text: '这句是普通歌词' },
  ]);
});

test('clears credit translation without dropping original lyric and without mutating input', () => {
  const originalLine = {
    time: 1000,
    text: 'Hello world',
    translation: 'QQ音乐享有本翻译作品的著作权',
  };
  const creditOnlyTranslation = {
    time: 2000,
    text: '',
    translation: 'Lyrics by John',
  };

  const output = stripCreditLines([originalLine, creditOnlyTranslation]);
  assert.deepEqual(output, [{ time: 1000, text: 'Hello world', translation: undefined }]);
  assert.equal(originalLine.translation, 'QQ音乐享有本翻译作品的著作权');
});

test('drops lines with empty text and whitespace-only translation', () => {
  const input = [
    { time: 1000, text: '', translation: '   \t  ' },
    { time: 2000, text: '   ', translation: '   ' },
    { time: 3000, text: '', translation: '真实译文' },
  ];
  assert.deepEqual(stripCreditLines(input), [{ time: 3000, text: '', translation: '真实译文' }]);
});
