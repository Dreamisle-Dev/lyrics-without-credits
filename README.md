# lyrics-without-credits

> Apple Music–style lyrics with all credits removed.

零依赖的歌词制作信息（Credits）、版权/赞助/平台声明及开头「歌名 - 歌手」头部剔除规则库与 ESM 识别引擎，供 [音梦屿（Dreamisle）](https://github.com/Dreameisle-Dev/Dreamisle-electron) 及其他音乐播放器使用。

中文 | [English](./README.en.md)

## 功能

- **单行识别（`isCreditLine` / `explainCreditLine`）**：按整行识别中/英/日/韩制作人员标签、复合标签链、冒号前后缀、版权符号与禁止翻唱声明、赞助/获奖文案、音乐平台版权/翻译公告，并可返回命中的规则标识便于排查。
- **多行清洗（`stripCreditLines`）**：剔除制作信息行，同时处理空冒号后紧跟的多人斜杠/顿号续行（`A/B/C`）、夹在两条声明之间的折行连接词，以及双语歌词中仅译文为制作信息的情况（不删原文）。
- **头部剔除（`stripSongHeader`）**：扫描开头前 5 行，结合音轨元数据或 LRC 标签（`[ti:]`/`[ar:]`/`[al:]`）剔除「歌名 - 歌手 / 专辑」头部行，兼容括号别名与多歌手乱序。
- **纯 JSON 规则数据（`rules/*.json`）**：词表、排除项与整句正则独立存放，其他语言项目可直接读取 JSON。

## 运行环境

- Node.js 20.10+ 或支持原生 ESM JSON Import Attributes（`import ... with { type: 'json' }`）的运行时（已在 Node 20/22 与 Electron 40 验证）。
- 零第三方运行时依赖，无需构建步骤。

## 引入方式

本项目暂未发布到 npm，可通过 Git Submodule 或直接克隆源码使用：

```bash
git submodule add https://github.com/Dreameisle-Dev/lyrics-without-credits.git packages/lyrics-without-credits
```

```js
import {
  isCreditLine,
  explainCreditLine,
  stripCreditLines,
  stripSongHeader,
  stripLyrics,
  createCreditsFilter,
} from './packages/lyrics-without-credits/src/index.js';

// 1. 单行判定
isCreditLine('作词/作曲：周杰伦'); // true
isCreditLine('Mixed & Mastered by Bob Ludwig'); // true
isCreditLine('制作一个梦：醒来全是空'); // false
isCreditLine('合唱：'); // false

// 2. 查看命中规则
explainCreditLine('母带后期处理录音室：Sterling Sound');
// { matched: true, rule: 'credit-suffix', candidate: '母带后期处理录音室：Sterling Sound' }

// 3. 批量清洗（多行制作信息 + 歌名/歌手头部）
const cleaned = stripLyrics(
  [
    { time: 0, text: '破茧 - 张韶涵 (Angela Zhang)' },
    { time: 100, text: '作词：曹德智 / 郭栋楠' },
    { time: 1000, text: '游走在梦境边缘' },
  ],
  { song: { title: '破茧', artist: '张韶涵' } }
);
// [{ time: 1000, text: '游走在梦境边缘' }]

// 4. 在默认规则上追加自定义词条（不影响默认实例）
const custom = createCreditsFilter({
  extraRules: {
    cjkLabels: ['声景设计'],
  },
});
custom.isCreditLine('声景设计：张三'); // true
```

## API

| 导出 | 说明 |
| --- | --- |
| `isCreditLine(text)` | 判断单行文本是否为制作/版权/赞助/平台声明，返回 `boolean`。 |
| `explainCreditLine(text)` | 返回 `{ matched, rule, candidate }`，用于定位命中规则。 |
| `stripCreditLines(lines)` | 过滤歌词行数组中的制作信息、续行与译文中的制作信息，不修改输入行对象。 |
| `stripSongHeader(lines, song, metadata?, options?)` | 剔除开头前 `scanLines`（默认 `5`）行中的歌名/歌手/专辑头部行。 |
| `stripLyrics(lines, { song?, metadata?, scanLines? })` | 依次执行 `stripCreditLines` 与（传入元数据时）`stripSongHeader`。 |
| `createCreditsFilter({ rules?, extraRules? })` | 创建自定义规则实例，`rules` 覆盖对应字段，`extraRules` 追加词条/正则。 |
| `defaultRules` | 只读默认规则对象。 |

TypeScript 类型声明见 [types/index.d.ts](./types/index.d.ts)。

## 规则文件

| 文件 | 内容 |
| --- | --- |
| [rules/labels-zh.json](./rules/labels-zh.json) | 中文制作/发行/录音/乐手/宣发/视觉/字幕标签（显式列出简繁体） |
| [rules/labels-ja.json](./rules/labels-ja.json) | 日文制作/版权标签 |
| [rules/labels-ko.json](./rules/labels-ko.json) | 韩文制作/乐手标签 |
| [rules/labels-en.json](./rules/labels-en.json) | 英文制作/乐手/发行/版权标签（小写，匹配时不区分大小写） |
| [rules/suffixes-zh.json](./rules/suffixes-zh.json) | 中文冒号前缀结尾后缀（如 `…录音室：`、`…制作人：`） |
| [rules/suffixes-en.json](./rules/suffixes-en.json) | 英文冒号前缀结尾后缀（如 `… Produced by:`、`… Arrangement:`） |
| [rules/platforms.json](./rules/platforms.json) | 音乐平台名与声明关键词 |
| [rules/exclusions.json](./rules/exclusions.json) | 防误杀排除表（空冒号分段提示、非冒号分隔符、行首括号提示） |
| [rules/space-credits.json](./rules/space-credits.json) | 空格分隔标签、序数乐器、`played by` 乐器、空冒号机构后缀、折行连接词 |
| [rules/special-patterns.json](./rules/special-patterns.json) | 版权/赞助/获奖等整句正则及对应示例 |

## 边界说明

- **不包含 LRC 解析器**：调用方需先将 `.lrc` 解析为 `{ text, translation?, ... }[]` 或逐行传入 `isCreditLine`。
- **只做整行剔除**：不截断行内文本，避免把与制作信息同行的正文歌词一并删除。
- **简繁体显式维护**：引擎不做自动简繁转换，新增中文词条需显式填写对应的简繁体。

## 贡献与测试

- **反馈漏剔除 / 误剔除**：直接提交 [漏剔除 Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml) 或 [误剔除 Issue](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml)，附上原始歌词行即可。
- **提交 PR**：修改对应 `rules/*.json`，在 `test/fixtures/credit-lines.json` 或 `test/fixtures/real-lyrics.json` 补充用例，运行测试通过后提交。详见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

```bash
npm test                # 运行规则校验、防误杀、ReDoS 与功能测试
npm run validate:rules  # 仅校验 rules/*.json 格式与重复项
```

## License

[CC0 1.0 Universal](./LICENSE)
