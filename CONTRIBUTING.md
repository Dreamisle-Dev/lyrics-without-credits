# 贡献指南（Contributing）

## 提交 Issue

发现未被剔除的制作/版权/平台文案，或正常歌词被误删时，可直接通过 Issue 表单反馈：

- [漏剔除反馈（Missed Credit）](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=missed-credit.yml)
- [误剔除反馈（False Positive）](https://github.com/Dreameisle-Dev/lyrics-without-credits/issues/new?template=false-positive.yml)

提交时请粘贴 LRC 原始整行，保留原有的标点、空格、括号和简繁体。

## 提交 Pull Request

仓库无构建步骤、无第三方依赖，使用 Node.js 20.10+ 即可直接运行测试。

### 规则文件对照

| 场景示例 | 目标文件 | 说明 |
| --- | --- | --- |
| `音乐统筹助理：张三`、`聲樂指導：李四` | `rules/labels-zh.json` | 明确的中文「标签 + 分隔符」开头；简繁体需显式列出 |
| `ミックスダウン：田中` | `rules/labels-ja.json` | 日文标签 |
| `보컬 디렉팅：홍길동` | `rules/labels-ko.json` | 韩文标签 |
| `Vocal Director: Jane`、`Recorded by John` | `rules/labels-en.json` | 英文标签统一小写（匹配时不区分大小写） |
| `某市某录音室：…`、`特邀弦乐编曲：…` | `rules/suffixes-zh.json` / `rules/suffixes-en.json` | 冒号前有多种修饰前缀时，将末尾职位/机构名词加入后缀表 |
| `某平台享有本翻译作品的著作权`、`【某音乐】` | `rules/platforms.json` | 添加平台名后，所有平台声明与角标规则会自动生效 |
| `总策划 张三`、`第一二胡手：李四`、`Cello played by …` | `rules/space-credits.json` | 空格分隔标签、序数乐器、`played by` 乐器、空冒号机构后缀、折行连接词 |
| 版权/赞助/获奖等无固定冒号标签的整句 | `rules/special-patterns.json` | 需填写 `id`、`description` 与至少 1 条 `examples` |
| 正常歌词或演唱提示被误删（如 `【副歌】…`） | `rules/exclusions.json` | 加入防误杀排除表 |

### 编写要求

1. **禁止重复词条**：CI 会校验所有规则文件（英文词表按不区分大小写判重）。
2. **显式维护简繁体**：中文词条不做自动简繁转换，存在对应繁体写法时请一并补充。
3. **防误杀与防回溯**：
   - 不要将日常高频单字/歌词常用词放进后缀表或无冒号标签表；
   - `special-patterns.json` 中的正则应尽量锚定行首 `^`，对任意字符跨度使用有界量词（如 `.{0,80}?`），避免回溯风险。
4. **同步补充用例**：
   - 新增规则时在 `test/fixtures/credit-lines.json` 增加对应真实例子；
   - 修复误删时在 `test/fixtures/real-lyrics.json` 增加回归用例。

### 本地校验

```bash
npm test
```
