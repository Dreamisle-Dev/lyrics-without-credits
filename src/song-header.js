const DEFAULT_HEADER_SCAN_LINES = 5;

// 去掉空格、常见分隔符和标点后再比较，避免「保留 - 郭顶」「郭顶《保留》」这类
// 排版差异导致漏判。只用于头部比对，不用于展示。
function compactInfo(text) {
  if (typeof text !== 'string') return '';
  return text.toLowerCase().replace(/[\s\-–—/|·:：,，.。!！?？'‘’"“”()（）《》【】\[\]&+、]/g, '');
}

// 去掉所有成对括号里的内容（支持嵌套），用来处理带英文名/专辑宣传语的头部：
// 「破茧 - 张韶涵 (Angela Zhang)」「命运火焰 (《永劫无间》推广曲) - 詹雯婷」
function removeBracketedInfo(text) {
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

function splitArtistList(raw, splitDash = false) {
  if (typeof raw !== 'string') return [];
  const cleaned = removeBracketedInfo(raw);
  const sep = splitDash ? /[/／、,，&＆+\-–—]+/ : /[/／、,，&＆+]+|\s+[-–—]\s+/;
  return cleaned.split(sep).map(compactInfo).filter(Boolean);
}

function splitArtistSignature(raw) {
  const parts = splitArtistList(raw).sort();
  return parts.join('\u0000');
}

function matchesArtistAndTitle(rawText, title, rawArtist, artist, artistSignature, index) {
  if (!title || !artist) return false;
  const headerRaw = removeBracketedInfo(rawText);
  const headerCompact = compactInfo(headerRaw);
  if (!headerCompact) return false;

  if (headerCompact === title + artist || headerCompact === artist + title) {
    return true;
  }

  // 支持多位歌手顺序/署名差异，如：
  // - 音频「镜予歌/陈亦洺/尚辰」 vs LRC「陈亦洺、尚辰、镜予歌 - 千秋迭梦」
  // - 音频「Alan Walker/Iselin Solheim」 vs LRC「Alan Walker - Faded」
  // - 音频「3LAU/Carly Paige」 vs LRC「3LAU、Carly Paige、Marc... - Touch」
  // - 音频「不才、三体宇宙」 vs LRC「夜航星 (Night Voyager) - 蔡明希-不才/三体宇宙」
  // - 音频「伶」 vs LRC「散る散る満ちる (散落飘零) - 鹫尾伶菜」（前两行精确歌名 + 空格短横线）
  const songArtists = splitArtistList(rawArtist);
  const segments = headerRaw
    .split(/\s*[-–—|/／]+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 0; i < segments.length; i++) {
    if (compactInfo(segments[i]) !== title) continue;
    const otherRaw = [...segments.slice(0, i), ...segments.slice(i + 1)].join(' / ');
    if (!otherRaw) continue;

    if (artistSignature && splitArtistSignature(otherRaw) === artistSignature) {
      return true;
    }

    const otherTokens = new Set(splitArtistList(otherRaw, true));
    if (songArtists.length > 0 && songArtists.every((a) => otherTokens.has(a))) {
      return true;
    }
    if (songArtists.length > 1 && songArtists[0].length >= 2 && otherTokens.has(songArtists[0])) {
      return true;
    }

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
 * 去掉内嵌歌词常见的「歌名 - 歌手」头部。
 *
 * 只扫描开头几行，并且要求整行基本只由歌名/歌手/专辑组成（或单独成行），
 * 避免把正文里恰好出现歌名或歌手名的歌词删掉。
 *
 * @param {Array<{text: string, translation?: string}>} lines
 * @param {{title?: string, artist?: string, album?: string}|null} song
 * @param {{title?: string, artist?: string, album?: string}|null} [lrcMetadata]
 * @param {{scanLines?: number}} [options]
 */
export function stripSongHeader(lines, song, lrcMetadata = null, options = {}) {
  if (!Array.isArray(lines) || lines.length === 0 || (!song && !lrcMetadata)) return lines;

  const scanLines =
    Number.isInteger(options?.scanLines) && options.scanLines > 0
      ? options.scanLines
      : DEFAULT_HEADER_SCAN_LINES;

  const sources = [];
  const metaList = [song, lrcMetadata].filter(Boolean);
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
  if (sources.length === 0) return lines;

  const limit = Math.min(lines.length, scanLines);
  const head = lines.slice(0, limit);

  // 「歌名 + 歌手」「歌手 + 歌名」；有专辑时再允许三者按任意顺序拼接
  const combined = new Set();
  const titleSet = new Set();
  const artistSet = new Set();

  for (const src of sources) {
    for (const t of src.titleVariants) titleSet.add(t);
    for (const a of src.artistVariants) artistSet.add(a);

    if (src.titleVariants.length > 0 && src.artistVariants.length > 0) {
      for (const t of src.titleVariants) {
        for (const a of src.artistVariants) {
          combined.add(t + a);
          combined.add(a + t);
          if (src.album) {
            const permute = (items) =>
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

  const headerTextOf = (line) =>
    compactInfo(removeBracketedInfo(line.text || line.translation || ''));
  const hasArtistLine =
    artistSet.size > 0 &&
    head.some((line) => {
      const h = headerTextOf(line);
      const raw = line.text || line.translation || '';
      return (
        artistSet.has(h) ||
        sources.some((s) => s.artistSignature && splitArtistSignature(raw) === s.artistSignature)
      );
    });

  return lines.filter((line, index) => {
    if (index >= limit) return true;

    const rawText = line.text || line.translation || '';
    if (!rawText) return true;
    const headerText = headerTextOf(line);
    if (!headerText) return true;

    // 单独成行的歌手名；或紧挨着歌手行的歌名行（常见内嵌歌词头两行）
    if (
      artistSet.has(headerText) ||
      sources.some((s) => s.artistSignature && splitArtistSignature(rawText) === s.artistSignature)
    ) {
      return false;
    }
    if (titleSet.has(headerText) && (hasArtistLine || /[-–—/|·]\s*$/.test(rawText))) {
      return false;
    }

    // 「歌名 - 歌手」「歌手 / 歌名」「歌名 - 歌手 - 专辑」等组合行；
    // 括号里的英文名/专辑宣传语已在 headerTextOf 里去掉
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
