# lyrics-without-credits

> Apple Music–style lyrics with all credits removed.

零依赖的歌词制作信息（Credits）、版权/赞助/平台声明与「歌名 - 歌手」头部剔除规则库及识别引擎。

脱胎于本地音乐播放器 [音梦屿（Dreamisle）](https://github.com/Dreameisle-Dev/Dreamisle-electron)，将规则词表完全数据化（纯 JSON），方便更多使用者一起补充漏剔除的制作人员/版权/平台文案，也方便其他音乐播放器（不限语言）直接复用。

中文 | [English](./README.en.md)

## 特性

- **零运行时依赖**：原生 ESM，直接运行在 Node.js 20.10+、现代浏览器、Electron（支持 `file://`）、Deno、Bun。
- **规则与代码解耦**：所有词表、平台名、误杀排除项与特殊整句正则都保存在 `rules/*.json`，非 JS 项目（Rust / Python / Swift / Kotlin 等）可直接读取 JSON 规则。
- **防误杀设计**：
  - 按整行判定，不做行内截断；
  - 区分真实歌词与制作标签（如保留 `制作一个梦：…`、`Written in the stars`、`合唱：`、`【合唱】…`、`Music | 音乐`）；
  - 确定性扫描，避免嵌套量词回溯（ReDoS）。
- **全套清洗能力**：
  - `isCreditLine(text)` — 单行制作/版权/赞助/平台声明识别
  - `explainCreditLine(text)` — 返回命中的具体规则标识，便于排查漏判/误判
  - `stripCreditLines(lines)` — 多行清洗（处理空冒号后的 `A/B/C` 多人续行、夹在两条声明间的折行连接词、译文为制作信息时的单独清理）
  - `stripSongHeader(lines, song, metadata?)` — 剔除开头前 5 行的「歌名 - 歌手 / 专辑」头部（支持多歌手乱序、括号别名与宣传语）
  - `stripLyrics(lines, options?)` — 一站式执行 `stripCreditLines` + `stripSongHeader`
  - `createCreditsFilter({ rules?, extraRules? })` — 支持在默认规则基础上追加自定义词条或正则

## 快速使用

### 安装 / 引入

- **Git Submodule**（推荐用于本地项目）：
  ```bash
  git submodule add https://github.com/Dreameisle-Dev/lyrics-without-credits.git packages/lyrics-without-credits
  ```
- **npm**（发布后）：
  ```bash
  npm install lyrics-without-credits
  ```

### 代码示例

```js
import {
  isCreditLine,
  explainCreditLine,
  stripCreditLines,
  stripSongHeader,
  stripLyrics,
  createCreditsFilter,
} from 'lyrics-without-credits';

// 1. 单行识别
isCreditLine('作词/作曲：周杰伦'); // true
isCreditLine('Mixed & Mastered by Bob Ludwig'); // true
isCreditLine('Salt - Ava Max QQ音乐享有本翻译作品的著作权'); // true
isCreditLine('制作一个梦：醒来全是空'); // false（防误伤正文）
isCreditLine('合唱：'); // false（保留分段提示）

// 2. 查看命中的规则（调试/排查用）
explainCreditLine('母带后期处理录音室：Sterling Sound');
// => { matched: true, rule: 'credit-suffix', candidate: '母带后期处理录音室：Sterling Sound' }

// 3. 批量清洗解析后的歌词行（含续行、译文清理与歌名/歌手头部）
const cleaned = stripLyrics(
  [
    { time: 0, text: '破茧 - 张韶涵 (Angela Zhang)' },
    { time: 100, text: '作词：曹德智 / 郭栋楠' },
    { time: 200, text: '作曲：文颖秋' },
    { time: 1000, text: '游走在梦境边缘' },
  ],
  { song: { title: '破茧', artist: '张韶涵' } }
);
// => [{ time: 1000, text: '游走在梦境边缘' }]

// 4. 追加应用自定义规则（不污染默认规则）
const filter = createCreditsFilter({
  extraRules: {
    cjkLabels: ['声景设计'],
    platforms: { names: ['示例音乐'] },
  },
});
filter.isCreditLine('声景设计：张三'); // true
```

### 直接消费纯 JSON 规则（跨语言复用）

所有规则文件位于 [`rules/`](./rules/) 目录，也可通过 package exports 引入：

| 文件 | 用途 |
| --- | --- |
| [`rules/labels-zh.json`](./rules/labels-zh.json) | 中文制作/发行/录音/乐手/宣发/视觉/字幕标签（显式列出简繁体） |
| [`rules/labels-ja.json`](./rules/labels-ja.json) | 日文常见制作/版权标签 |
| [`rules/labels-ko.json`](./rules/labels-ko.json) | 韩文常见制作/乐手标签 |
| [`rules/labels-en.json`](./rules/labels-en.json) | 英文制作/乐手/发行/版权标签 |
| [`rules/suffixes-zh.json`](./rules/suffixes-zh.json) | 中文冒号前词尾后缀（如 `…录音室：`、`…制作人：`、`…设计团队：`） |
| [`rules/suffixes-en.json`](./rules/suffixes-en.json) | 英文冒号前词尾后缀（如 `… Produced by:`、`… Arrangement:`） |
| [`rules/platforms.json`](./rules/platforms.json) | 音乐平台名与版权/翻译/企划声明关键词 |
| [`rules/exclusions.json`](./rules/exclusions.json) | 防误杀排除词表（空冒号分段提示、非冒号分隔符、行首括号标签） |
| [`rules/space-credits.json`](./rules/space-credits.json) | 空格分隔标签、序数乐器、`played by` 乐器、空冒号机构后缀、折行连接词 |
| [`rules/special-patterns.json`](./rules/special-patterns.json) | 版权符号、禁止翻唱、赞助、获奖等整句正则规则（附示例） |

## 如何贡献漏剔除 / 误剔除的歌词

非常欢迎大家把日常听歌时遇到的**漏剔除**或**误剔除**歌词行贡献进来！

### 方式一：不会写代码？直接提 Issue（30 秒）

- 遇到**应该剔除却没剔除**的文本：打开 [漏剔除反馈表单](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml)，把原歌词行直接贴进来即可。
- 遇到**正常歌词被误删**：打开 [误剔除反馈表单](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml) 反馈。

### 方式二：直接修改规则提 PR（1 分钟）

1. 在 [`rules/`](./rules/) 中找到对应分类的 JSON 文件并添加词条（无需构建步骤，甚至可直接在 GitHub 网页编辑）；
2. 在 [`test/fixtures/credit-lines.json`](./test/fixtures/credit-lines.json)（漏剔除）或 [`test/fixtures/real-lyrics.json`](./test/fixtures/real-lyrics.json)（防误杀）中补上对应的真实歌词行；
3. 本地运行 `npm test`（仅需 Node.js 20.10+，无需 `npm install`），全部通过后提交 PR。

详细规则说明请查看 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 本地开发与测试

```bash
npm test            # 运行全部规则完整性、防误杀、ReDoS 与功能测试
npm run validate:rules  # 仅校验 rules/*.json 规范与重复项
```

## License

[CC0 1.0 Universal](./LICENSE)
