import test from 'node:test';
import assert from 'node:assert/strict';
import { stripLyrics, stripSongHeader } from '../dist/index.js';

test('strips standard title - artist and bracketed promo headers', () => {
  const lines = [
    { time: 0, text: '破茧 - 张韶涵 (Angela Zhang)' },
    { time: 1000, text: '游走在梦境边缘' },
  ];

  const out = stripSongHeader(lines, { title: '破茧', artist: '张韶涵' });
  assert.deepEqual(out, [{ time: 1000, text: '游走在梦境边缘' }]);
});

test('strips separate title and artist lines at opening', () => {
  const lines = [
    { time: 0, text: '保留' },
    { time: 200, text: '郭顶' },
    { time: 1000, text: '给我一个理由' },
  ];

  const out = stripSongHeader(lines, { title: '保留', artist: '郭顶' });
  assert.deepEqual(out, [{ time: 1000, text: '给我一个理由' }]);
});

test('handles multi-artist order and partial artist attribution differences', () => {
  const reordered = stripSongHeader(
    [
      { time: 0, text: '陈亦洺、尚辰、镜予歌 - 千秋迭梦' },
      { time: 1000, text: '正文第一句' },
    ],
    { title: '千秋迭梦', artist: '镜予歌/陈亦洺/尚辰' }
  );
  assert.deepEqual(reordered, [{ time: 1000, text: '正文第一句' }]);

  const partial = stripSongHeader(
    [
      { time: 0, text: 'Alan Walker - Faded' },
      { time: 1000, text: 'You were the shadow to my light' },
    ],
    { title: 'Faded', artist: 'Alan Walker/Iselin Solheim' }
  );
  assert.deepEqual(partial, [{ time: 1000, text: 'You were the shadow to my light' }]);
});

test('does not strip song title/artist appearing after header scan window or inside real sentences', () => {
  const lines = [
    { time: 0, text: '第一句' },
    { time: 1000, text: '保留一点温柔给我' },
    { time: 2000, text: '第三句' },
    { time: 3000, text: '第四句' },
    { time: 4000, text: '第五句' },
    { time: 5000, text: '保留 - 郭顶' },
  ];

  const out = stripSongHeader(lines, { title: '保留', artist: '郭顶' });
  assert.deepEqual(out, lines);
});

test('stripLyrics runs both credit stripping and header stripping together', () => {
  const lines = [
    { time: 0, text: '夜航星 (Night Voyager) - 蔡明希-不才/三体宇宙' },
    { time: 100, text: '作词：三体宇宙' },
    { time: 200, text: '作曲：某人' },
    { time: 1000, text: '点亮微弱的星光' },
  ];

  const out = stripLyrics(lines, {
    song: { title: '夜航星', artist: '不才、三体宇宙' },
  });
  assert.deepEqual(out, [{ time: 1000, text: '点亮微弱的星光' }]);
});

test('preserves intra-word hyphens like Spider-Man when splitting title/artist header segments', () => {
  const lines = [
    { time: 0, text: 'Spider-Man - Artist A / Artist B' },
    { time: 1000, text: 'Friendly neighborhood lyric' },
  ];
  const out = stripSongHeader(lines, { title: 'Spider-Man', artist: 'Artist A / Artist C' });
  assert.deepEqual(out, [{ time: 1000, text: 'Friendly neighborhood lyric' }]);
});

test('guards non-array inputs and null/non-object items safely', () => {
  assert.deepEqual(stripSongHeader(null, { title: 'Song', artist: 'Artist' }), []);
  assert.deepEqual(stripSongHeader(undefined, { title: 'Song', artist: 'Artist' }), []);
  assert.deepEqual(stripSongHeader('invalid', { title: 'Song', artist: 'Artist' }), []);

  const withNulls = [
    null,
    { time: 0, text: 'Song - Artist' },
    undefined,
    { time: 1000, text: 'Real lyric' },
  ];
  assert.deepEqual(stripSongHeader(withNulls, { title: 'Song', artist: 'Artist' }), [
    null,
    undefined,
    { time: 1000, text: 'Real lyric' },
  ]);
});
