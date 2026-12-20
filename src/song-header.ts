/**
 * 歌词开头「歌名 - 歌手 / 专辑」头部行剔除模块。
 *
 * 设计约束：
 * 1. 只检查开头前 `scanLines` 行（默认 5 行），后续正文永不触碰。
 * 2. 仅当整行归一化后由歌名/歌手/专辑组合而成（或满足严格的单独行条件）时才剔除，
 *    避免误删正文中恰好包含歌名或歌手名的歌词句。
 * 3. 比较前剥离成对括号内容与标点空白，以兼容带英文别名、合作歌手乱序或推广语的常见头部写法。
 */

import type { LyricLine } from './strip-lines.js';

export interface SongMetadata {
  title?: string;
  artist?: string;
  album?: string;
}

export interface StripSongHeaderOptions {
  /** Maximum number of leading lines to scan for song/artist headers (default: 5). */
  scanLines?: number;
}

interface HeaderSource {
  rawTitle: string;
  rawArtist: string;
  title: string;
  titleVariants: string[];
  artist: string;
  artistVariants: string[];
  artistSignature: string;
  album: string;
}

const DEFAULT_HEADER_SCAN_LINES = 5;

/**
 * 归一化文本用于头部等价比对（转小写并移除空白与常见分隔标点）。
 * 仅用于内部匹配，不影响输出展示。
 */
function compactInfo(text: string): string {
  if (typeof text !== 'string') return '';
  return text.toLowerCase().replace(/[\s\-–—/|·:：,，.。!！?？'‘’"“”()（）《》【】\[\]&+、]/g, '');
}

/**
 * 移除文本中所有成对括号（支持嵌套）内的附加说明，
 * 如 `破茧 - 张韶涵 (Angela Zhang)`、`命运火焰 (《永劫无间》推广曲) - 詹雯婷`。
 */
function removeBracketedInfo(text: string): string {
  let depth = 0;
  let out = '';
  for (const ch of text) {
    if ('（(【〖[《「『'.includes(ch)) {
      depth++;
      continue;
    }
    if ('）)】〗]》」』'.includes(ch)) {
      if (depth > 0) depth--;
      continue;
    }
    if (depth === 0) out += ch;
  }
  return out;
}

/**
 * 按常见多歌手分隔符拆分歌手列表并归一化。
 * `splitDash` 为 true 时额外按连字符切分（用于兼容 `蔡明希-不才/三体宇宙` 这类合并署名）。
 */
function splitArtistList(raw: string, splitDash = false): string[] {
  if (typeof raw !== 'string') return [];
  const cleaned = removeBracketedInfo(raw);
  const sep = splitDash ? /[/／、,，&＆+\-–—]+/ : /[/／、,，&＆+]+|\s+[-–—]\s+/;
  return cleaned.split(sep).map(compactInfo).filter(Boolean);
}

/** 生成与歌手顺序无关的签名，用于匹配顺序不同的多人合作署名。 */
function splitArtistSignature(raw: string): string {
  const parts = splitArtistList(raw).sort();
  return parts.join('\u0000');
}

/**
 * 判断一行文本是否为「歌名 + 歌手」组合头部，兼容以下变体：
 * - 完整拼接：`歌名 - 歌手`、`歌手 - 歌名`、`郭顶《保留》`
 * - 多歌手顺序不同：`镜予歌/陈亦洺/尚辰` vs `陈亦洺、尚辰、镜予歌 - 千秋迭梦`
 * - 多歌手部分署名：`Alan Walker/Iselin Solheim` vs `Alan Walker - Faded`
 * - 艺名与本名并列：`不才、三体宇宙` vs `夜航星 (Night Voyager) - 蔡明希-不才/三体宇宙`
 * - 前两行中带空格短横线的扩展署名：`伶` vs `散る散る満ちる (散落飘零) - 鹫尾伶菜`
 */
function matchesArtistAndTitle(
  rawText: string,
  title: string,
  rawArtist: string,
  artist: string,
  artistSignature: string,
  index: number
): boolean {
  if (!title || !artist) return false;
  const headerRaw = removeBracketedInfo(rawText);
  const headerCompact = compactInfo(headerRaw);
  if (!headerCompact) return false;

  if (headerCompact === title + artist || headerCompact === artist + title) {
    return true;
  }

  const songArtists = splitArtistList(rawArtist);
  const segments = headerRaw
    .split(/\s+-\s+|\s*[–—|/／]+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 0; i < segments.length; i++) {
    if (compactInfo(segments[i]) !== title) continue;
    const otherRaw = [...segments.slice(0, i), ...segments.slice(i + 1)].join(' / ');
    if (!otherRaw) continue;

    // 其余片段拆分后的歌手集合与音频元数据完全一致（忽略顺序）
    if (artistSignature && splitArtistSignature(otherRaw) === artistSignature) {
      return true;
    }

    // 其余片段包含音频元数据中的所有歌手，或命中多歌手曲目的主唱（长度 >= 2）
    const otherTokens = new Set(splitArtistList(otherRaw, true));
    if (songArtists.length > 0 && songArtists.every((a) => otherTokens.has(a))) {
      return true;
    }
    if (songArtists.length > 1 && songArtists[0].length >= 2 && otherTokens.has(songArtists[0])) {
      return true;
    }

    // 前两行放宽规则：精确匹配较长歌名 + 两侧带空格的短横线 + 无句中标点的短署名包含首歌手
    if (
      index < 2 &&
      title.length >= 3 &&
      /\s+[-–—]\s+/.test(headerRaw) &&
      otherRaw.length <= 40 &&
      !/[，。！？,.!?]/.test(otherRaw) &&
      songArtists[0] &&
      compactInfo(otherRaw).includes(songArtists[0])
    ) {
      return true;
    }
  }
  return false;
}

/**
 * 剔除歌词开头常见的「歌名 - 歌手 / 专辑」头部行。
 */
export function stripSongHeader<T extends LyricLine>(
  lines: readonly T[],
  song?: SongMetadata | null,
  lrcMetadata: SongMetadata | null = null,
  options: StripSongHeaderOptions = {}
): T[] {
  if (!Array.isArray(lines)) return [];
  if (lines.length === 0 || (!song && !lrcMetadata)) return lines.slice();

  const scanLines =
    typeof options?.scanLines === 'number' &&
    Number.isInteger(options.scanLines) &&
    options.scanLines > 0
      ? options.scanLines
      : DEFAULT_HEADER_SCAN_LINES;

  const sources: HeaderSource[] = [];
  const metaList = [song, lrcMetadata].filter(
    (item): item is SongMetadata => Boolean(item) && typeof item === 'object'
  );
  if (metaList.length === 0) return lines.slice();
  for (const primary of metaList) {
    const rawTitle = primary.title || lrcMetadata?.title || song?.title || '';
    const rawArtist = primary.artist || lrcMetadata?.artist || song?.artist || '';
    const rawAlbum = primary.album || lrcMetadata?.album || song?.album || '';
    const title = compactInfo(rawTitle);
    const titleNoBracket = compactInfo(removeBracketedInfo(rawTitle));
    const artist = compactInfo(rawArtist);
    const artistNoBracket = compactInfo(removeBracketedInfo(rawArtist));
    const album = compactInfo(rawAlbum);
    if (title || artist) {
      sources.push({
        rawTitle,
        rawArtist,
        title,
        titleVariants: [...new Set([title, titleNoBracket].filter(Boolean))],
        artist,
        artistVariants: [...new Set([artist, artistNoBracket].filter(Boolean))],
        artistSignature: splitArtistSignature(rawArtist),
        album,
      });
    }
  }
  if (sources.length === 0) return lines.slice();

  const limit = Math.min(lines.length, scanLines);
  const head = lines.slice(0, limit);

  // 预构建「歌名 + 歌手」「歌手 + 歌名」及（存在专辑时的）三元组全排列组合集合。
  const combined = new Set<string>();
  const titleSet = new Set<string>();
  const artistSet = new Set<string>();

  for (const src of sources) {
    for (const t of src.titleVariants) titleSet.add(t);
    for (const a of src.artistVariants) artistSet.add(a);

    if (src.titleVariants.length > 0 && src.artistVariants.length > 0) {
      for (const t of src.titleVariants) {
        for (const a of src.artistVariants) {
          combined.add(t + a);
          combined.add(a + t);
          if (src.album) {
            const permute = (items: string[]): string[][] =>
              items.length <= 1
                ? [items]
                : items.flatMap((item, i) =>
                    permute([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [
                      item,
                      ...rest,
                    ])
                  );
            for (const permutation of permute([t, a, src.album])) {
              combined.add(permutation.join(''));
            }
          }
        }
      }
    } else if (src.titleVariants.length > 0 && src.album) {
      for (const t of src.titleVariants) {
        combined.add(t + src.album);
        combined.add(src.album + t);
      }
    }
  }

  const rawTextOf = (line: T): string => {
    if (!line || typeof line !== 'object') return '';
    if (typeof line.text === 'string' && line.text) return line.text;
    if (typeof line.translation === 'string' && line.translation) return line.translation;
    return '';
  };

  const headerTextOf = (line: T): string => compactInfo(removeBracketedInfo(rawTextOf(line)));

  // 仅当扫描窗口内同时存在独立歌手行（或该行自带尾部分隔符）时，才把单独的歌名行视作头部，
  // 防止把恰好与歌名相同的第一句歌词误删。
  const hasArtistLine =
    artistSet.size > 0 &&
    head.some((line) => {
      const raw = rawTextOf(line);
      if (!raw) return false;
      const h = headerTextOf(line);
      return (
        artistSet.has(h) ||
        sources.some((s) => Boolean(s.artistSignature) && splitArtistSignature(raw) === s.artistSignature)
      );
    });

  return lines.filter((line, index) => {
    if (index >= limit) return true;
    if (!line || typeof line !== 'object') return true;

    const rawText = rawTextOf(line);
    if (!rawText) return true;
    const headerText = headerTextOf(line);
    if (!headerText) return true;

    if (
      artistSet.has(headerText) ||
      sources.some((s) => Boolean(s.artistSignature) && splitArtistSignature(rawText) === s.artistSignature)
    ) {
      return false;
    }
    if (titleSet.has(headerText) && (hasArtistLine || /[-–—/|·]\s*$/.test(rawText))) {
      return false;
    }

    if (combined.has(headerText)) return false;

    for (const src of sources) {
      for (const t of src.titleVariants) {
        for (const a of src.artistVariants) {
          if (matchesArtistAndTitle(rawText, t, src.rawArtist, a, src.artistSignature, index)) {
            return false;
          }
        }
      }
    }

    return true;
  });
}
