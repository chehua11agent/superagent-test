# CET-4 听力词汇数据

面向「听音 → 词义 / 拼写」的 CET-4 核心词数据。当前包含 **2607 个核心词**（基础字段）和 **72 个精讲种子词**（词根、搭配、原创考试语境例句、同义替换），由脚本从仓库内的 ECDICT 子集重建，可离线复现。

## 文件

| 文件 | 说明 |
| --- | --- |
| `words.json` | 2607 个核心词 + 6 个主题课包 + 元信息；主数据文件 |
| `visual-coverage.json` | 可视化词覆盖率分析：直接可画、场景化候选、分类与抽样 |
| `lessons/01-campus.json` | 校园学习 12 词精讲 |
| `lessons/02-work.json` | 工作求职 12 词精讲 |
| `lessons/03-travel.json` | 出行交通 12 词精讲 |
| `lessons/04-health.json` | 健康心理 12 词精讲 |
| `lessons/05-environment.json` | 环境自然 12 词精讲 |
| `lessons/06-tech.json` | 科技社会 12 词精讲 |
| `focus.json` | 易混词辨析（11 组）+ 重点讲解（11 条） |
| `families.json` | 16 组词族 / 词形（62 个词），每组可选 `formExample` 挖空句 |
| `contrast.json` | 632 组近义辨析（ECDICT resemble 过滤，含中文用法区别） |
| `culture.json` | 33 个词的流行文化联想（游戏/音乐/影视/科技；编辑内容，不是词源） |
| `inflections.json` | 2168 个词的 ECDICT 变形（复数/时态/比较级等） |
| `common-words.json` | 例句/语境里出现、但不在 2607 核心词内的基础词（ECDICT，2239 个） |
| `playlists.json` | 2 个公开歌单索引（用户网易云「真好」99 首 + QQ 1225 首，只存命中的四级词，不存歌词） |
| `handout-map.json` | 讲义 OCR 的词头 → 书页页码索引（1987/2607，76.2%）；不含原书释义 |
| `source/ecdict-core.json` | 从 ECDICT 抽取的 2607 词基础字段（MIT） |
| `source/wordroots.json` | ECDICT `wordroot` 子集 |
| `source/synonyms.json` | ECDICT `resemble` 同义组子集 |

## 选词口径

- **选词键**：公开 CET-4 2607 词表（完整版，参考 [PassWord 学习中心](https://password.oometa.ai/guide/wordlist/cet4.html)）。词条本身是事实性考试词表，不复制第三方站点的中文释义；中文释义走 ECDICT。
- **基础字段**：音标、词性、中文释义、英文释义、COCA/BNC 词频、CET-4/6 等标签、Collins/Oxford 星级，来自 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT）。
- **词根**：来自 ECDICT `wordroot`；只保留核心词中能精确命中的词根，避免用前后缀硬拆。
- **同义组**：来自 ECDICT `resemble`；用于「同义替换」题，种子词的同义词经过人工挑选。
- **搭配 / 例句**：只有 72 个种子词有。例句是为四级听力场景**原创**的考试语境句，不是真题原文，也不冒充真题。
- **2607 词表的来源**只用于确定「考哪些词」；释义、音标、词频均走 ECDICT，避免直接搬运第三方词表的中文内容。

## JSON 结构

```json
{
  "meta": { "version": 1, "coreCount": 2607, "seedCount": 72, "sources": [] },
  "packs": [{ "id": "campus", "title": "校园学习", "words": ["assignment"] }],
  "words": [
    {
      "id": "assignment",
      "word": "assignment",
      "phonetic": "/əˈsaɪnmənt/",
      "pos": "n.",
      "meaning": "作业；任务；分配",
      "meaningFull": "n. 分配, 功课, 任务 ...",
      "definition": "n. a duty that you are assigned to perform ...",
      "freqRank": 3037,
      "band": 3,
      "tags": ["gk", "cet4", "cet6"],
      "collins": 2,
      "oxford": 1,
      "root": { "form": "as- + sign(标记) + -ment", "note": "..." },
      "synonyms": ["task", "homework"],
      "synonymGroup": "这组词都有“任务”的意思...",
      "focus": { "pairs": ["aboard-abroad"], "note": null },
      "collocations": ["hand in an assignment", "a writing assignment"],
      "examples": [{ "en": "...", "zh": "..." }],
      "visual": { "kind": "object", "category": "paper", "emoji": "📝" },
      "visualTier": "direct",
      "theme": "campus",
      "lesson": "campus",
      "seed": true
    }
  ]
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `band` | 词频带：1 ≤1500，2 ≤3000，3 ≤4500，4 ≤6000，5 更高或未知 |
| `visual.kind` | `object` / `scene` / `action` / `abstract`；抽象词不硬配图 |
| `visualTier` | `direct` 直接可画；`scene` 场景化候选；`abstract` 走词 DNA |
| `root` | 种子词是人工注释；核心词是 ECDICT 精确词根，可能为 `null` |
| `collocations` / `examples` | 只有 `seed: true` 的词有 |
| `synonyms` | 种子词人工筛选；核心词来自 ECDICT 同义组，可能噪声较大 |
| `theme` | `campus` / `work` / `travel` / `health` / `environment` / `tech` / `society` / `general` |
| `focus` | 该词所属的易混辨析组 id，以及单条重点讲解；可空 |
| `handoutPage` | 讲义中的书页页码；没有匹配到为 `null` |
| `examPriority` | 0–1 考试频率代理权重（词频 + 讲义页码 + 种子加成） |
| `priorityLabel` | `high` / `mid` / `low`，对应高频/中频/低频 |
| `family` | 该词所属的词族 id/title；没有为 `null` |
| `contrast` | 词库级的 632 组近义辨析；每组含词、词性、释义、用法区别、可选例句 |
| `culture` | 每个词的流行文化联想 tags/hooks；没有为 `null` |

## 重建

```bash
node scripts/build-cet4-listening-data.mjs
```

脚本会重新生成：

- `data/cet4-listening/words.json`
- `data/cet4-listening/visual-coverage.json`
- `prototype/listening-vocab/data.js`

如果修改了 `lessons/*.json`，重新运行即可；`source/` 不用动。

## 配图覆盖结论

当前启发式分类结果（`visual-coverage.json`）：

- 2607 个核心词中，**566 个（21.7%）可直接描绘**；
- 另有 **477 个高频抽象词**可作为场景化 / 隐喻化候选；
- 两者合计 **1043 个，正好 40%**，作为配图预算上限；
- 剩余 1564 个走「词根 + 搭配 + 例句」的抽象词卡片。

这只是**工作量估算**，不是最终美术结论。直接可画的比例明显低于原先「约 40% 都可直接配图」的假设；40% 应理解为「直接图 + 场景图」的预算，而不是图鉴式插画覆盖率。详见 `docs/research/cet4-listening-visual-coverage.md`。

## 边界与版权

- **ECDICT**：MIT License；完整许可文本与上游链接见 `source/LICENSE-ECDICT.txt`。
- **CET-4 2607 词表**：仅作为选词键；词条本身是公开考试词表，不复制其释义。
- **例句**：72 个种子词的例句为原创，不是真题原文；不能当作「真题语料库」使用。
- **配图**：当前没有使用牛津图解词典或任何版权图库。原型中的图像位使用 emoji / 占位视觉，正式配图需另做授权与画风统一。
- **音标**：来自公开词表的 IPA 转写，已统一为 `/.../` 形式；ECDICT 释义与词频为英文数据。
- **未完成字段**：2607 个核心词中，只有 72 个有精讲搭配和例句；另加 `focus.json` 的 11 组辨析 + 11 条讲解。其余词的 `root`、`collocations`、`examples` 为空，需要后续批次补齐。不要把它当作「2607 词全部精讲完成」。
- **focus.json** 的辨析/讲解为原创内容，未从版权词书复制；引用词书只用于确定 CET-4 词头与单元覆盖。
- **handout-map.json** 只包含词头 + 页码索引，不含讲义释义/例句/插图；原始 PDF 和 OCR 全文不进入仓库。
- **families.json** 的词族分组参考讲义中的核心词/星号派生词，但释义和说明用 ECDICT 与原创表达重写，未整段复制原书。
- **contrast.json** 来自 ECDICT `resemble` 的 MIT 数据，按现有 2607 词过滤，只保留含至少 2 个核心词的组；中文用法区别来自 ECDICT。
