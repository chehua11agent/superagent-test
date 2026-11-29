# 单词 × 流行文化：可用的公开来源

> 目标：给 CET-4 词条找“文化记忆钩子”，而不是把歌词/台词整段搬进来。
> 结论：没有找到一个现成的、覆盖 CET-4 2607 词的“单词 ↔ 流行文化”开放数据集；只能用若干公开来源交叉补充，并逐条人工写。

## 1. 搜到的仓库/网站

| 来源 | 内容 | 许可 | 能不能直接用 |
| --- | --- | --- | --- |
| [PopVocab](https://github.com/dylmcbuckets/PopVocab) | “Vocabulary Lessons in Pop Culture”，用流行文化做词汇课 | 仓库未标许可证 | 只做参考，不复制内容 |
| [etymology-db](https://github.com/droher/etymology-db) | 380 万条词源关系（Wiktionary 派生） | Apache-2.0 | 可用于词源，不是流行文化 |
| [WAX](https://github.com/ChunhuaLiu596/WAX) | 词联想解释数据集 | 未标许可证 | 只做参考 |
| [word-image-mnemonic](https://github.com/thvfrt4/word-image-mnemonic) | 中文图像记忆 + 间隔复习的 Codex skill | MIT | 可参考方法，不是词库 |
| [MusicBrainz](https://musicbrainz.org/) | 音乐人/乐队/流派/tag 的开放数据库 | CC0 / 部分 CC BY-NC-SA | 可查音乐事实；需逐条写联想 |
| [Wikimedia Commons](https://commons.wikimedia.org/) | 公共领域/CC 图片库 | 每张图不同 | 当前环境连接超时，未导入 |

## 2. 为什么没有自动导入

- PopVocab/WAX 没有明确许可证，不能把内容直接搬进公开仓库。
- etymology-db 是词源，不是“这个词和哪款游戏/哪首歌有关”。
- MusicBrainz 能查乐队/流派，但不能自动判断“gear ↔ Metal Gear”这种跨媒介联想。
- 自动生成的“文化关联”很容易错配；用户明确要求“必须和词正确对应”，所以当前 `culture.json` 的 33 条是逐条写的编辑内容，并在 UI 标明“联想，不是词源”。

## 3. 当前做法

- `data/cet4-listening/culture.json`：33 个核心词的 tags + hooks（游戏/音乐/影视/科技/动漫）。
- 例：gear ↔ Metal Gear、hip ↔ hip-hop、alternative ↔ alternative rock、underground ↔ 地下音乐、harness ↔ DSH Harness、studio ↔ Studio Ghibli、opera ↔ soap opera。
- 不收录歌词、台词长段；只写一句事实/联想。
- 12 个词有 QQ 音乐/网易云官方搜索链接；只跳官方搜索，不嵌入播放器、不抓歌词、不读账号。
- 用户给的 QQ 音乐歌单链接解析到 playlist 9814799541，但接口返回 check privacy error；没有绕过登录/隐私去抓歌单。
- UI：词库可筛「文化联想」，详情/反馈显示；搜索可搜标题和文本。

## 4. 后续可扩展

1. 用 MusicBrainz 的 tag/artist 数据补音乐类词（jazz、opera、orchestra、rhythm 等），但仍需人工写一句准确联想。
2. 用 etymology-db（Apache-2.0）补词源块，和“流行文化”分开标注。
3. 图片：Wikimedia Commons 可用时，按词下载、逐张人工核对、记录作者/许可证；当前网络不可达。
4. 若要覆盖 566 个可视词，建议先做 50 张样张人工验收，再批量。
