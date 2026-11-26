# 贡献指南（Contributing）

感谢你帮助完善 `lyrics-without-credits`！每一条新补充的制作信息词条或误杀反例，都会让所有接入本规则库的音乐播放器受益。

## 方式一：提交 Issue（推荐非开发者）

如果你在听歌时发现某些制作/版权/宣传文字没有被剔除，或者正常歌词被误删：

1. 直接使用 Issue 模板提交：
   - [漏剔除反馈（Missed Credit）](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml)
   - [误剔除反馈（False Positive）](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml)
2. **请尽量粘贴 LRC 原文整行**（保留原本的冒号、括号、空格、符号和简繁体），不要手打改写。

## 方式二：直接提 Pull Request

本仓库没有任何构建步骤，也不需要安装第三方依赖（Node.js 20.10+ 即可直接运行测试）。

### 1. 我应该修改哪个规则文件？

| 你遇到的歌词行样例 | 应该修改的文件 | 说明 |
| --- | --- | --- |
| `音乐统筹助理：张三`、`聲樂指導：李四` | `rules/labels-zh.json` | 明确的中文「标签 + 分隔符」开头；简繁体请显式成对列出 |
| `ミックスダウン：田中` | `rules/labels-ja.json` | 日文标签 |
| `보컬 디렉팅：홍길동` | `rules/labels-ko.json` | 韩文标签 |
| `Vocal Director: Jane`、`Recorded by John` | `rules/labels-en.json` | 英文标签统一使用小写（匹配时不区分大小写） |
| `某省某市某录音室：…`、`特邀弦乐编曲：…` | `rules/suffixes-zh.json` / `rules/suffixes-en.json` | 冒号前带有多种修饰前缀时，把末尾稳定的职位/机构名词加进后缀表即可，避免穷举所有前缀组合 |
| `某音乐平台享有本翻译作品的著作权`、`【某音乐】` | `rules/platforms.json` | 只需添加平台名，5 条平台声明/角标规则会自动生效 |
| `总策划 张三`、`第一二胡手：李四`、`Cello played by …` | `rules/space-credits.json` | 无冒号空格分隔标签、序数乐器、`played by` 乐器、空冒号机构后缀、多行折行连接词 |
| 版权/赞助/获奖/推广整句（无固定冒号标签） | `rules/special-patterns.json` | 必须写明 `id`、`description`、至少 1 条 `examples`，并保持正则边界清晰、无回溯风险 |
| 某分段提示或正常歌词被误删（如 `【副歌】…`） | `rules/exclusions.json` | 加入防误杀排除表 |

### 2. 添加规则时的注意事项

1. **避免重复词条**：CI 会检查每个规则文件内是否存在重复项（英文列表按不区分大小写判重）。
2. **简繁体显式维护**：中文词表采取所见即所得的显式维护方式。添加中文词条时，若存在繁体写法（如 `制作` / `製作`、`录音` / `錄音`），建议一并补充。
3. **严防误杀正常歌词**：
   - 不要把日常歌词高频词（如单个字「唱」「歌」「梦」「爱」）放进宽泛的后缀表或无冒号标签表；
   - 整句正则尽量锚定行首 `^`，对任意字符匹配使用有界量词（例如 `.{0,80}?` 而非 `.*`），防止误伤与 ReDoS。
4. **同步补充测试用例**：
   - 新增规则时，请在 [`test/fixtures/credit-lines.json`](./test/fixtures/credit-lines.json) 添加至少 1 条真实歌词行；
   - 修复误删时，请在 [`test/fixtures/real-lyrics.json`](./test/fixtures/real-lyrics.json) 添加被误删的正文歌词行作为回归保护。

### 3. 本地验证

```bash
npm test
```

所有测试（规则合法性、重复项校验、ReDoS 保护、正反用例、`stripCreditLines`、`stripSongHeader`）全部通过即可提交 PR。
