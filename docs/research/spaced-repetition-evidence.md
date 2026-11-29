# 记忆测试与间隔复习：证据、开源实现、怎么用

> 结论：Duolingo 没有开源完整 App，但**官方开源了它用的半衰期回归（HLR）模型和 1300 万条学习记录**；另外有成熟的 FSRS/Anki 开源调度器。真正“靠谱”的不是 hearts/XP，而是检索练习、间隔、交错、即时反馈。

## 1. Duolingo 到底开源了什么

- 官方仓库：[duolingo/halflife-regression](https://github.com/duolingo/halflife-regression)（MIT）。
- 内容：HLR 的 Python 实现、评估脚本、[1300 万条 Duolingo 学习记录](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/N8XJME)（361 MB）。
- 论文：Settles & Meeder, *A Trainable Spaced Repetition Model for Language Learning*, ACL 2016，[ACL Anthology](https://aclanthology.org/P16-1174/)，DOI 10.18653/v1/P16-1174。
- 它估计的是每个词在用户长期记忆里的“半衰期”，不是简单的固定 1/3/7 天盒子。
- 但**没有**开源 Duolingo App 的课程、hearts、XP、排行榜或全部题库。

## 2. 记忆测试的证据基础

| 方法 | 结论 | 代表研究 |
| --- | --- | --- |
| 检索练习 / 测试效应 | 先测试再复习，比反复重读保持更久；测试不是“检查”，本身就是学习 | Roediger & Karpicke 2006, *Test-enhanced learning*, DOI 10.1111/j.1467-9280.2006.01693.x；Adesope et al. 2017 元分析, DOI 10.3102/0034654316689306 |
| 间隔练习 | 同一内容分散到多天，比集中突击保持更好；间隔随掌握度拉长 | Cepeda et al. 2006, *Distributed practice in verbal recall tasks*, DOI 10.1037/0033-2909.132.3.354 |
| 交错练习 | 混合不同题型/词群，比一次只练一种更能迁移 | Rohrer & Taylor 2007, *The shuffling of mathematics problems improves learning*, DOI 10.1007/s11251-006-9006-1 |
| 合意困难 | 稍微难一点的提取（听写、填空、无选项回忆）比轻松再认更有效 | Bjork & Bjork 2011, *Making things hard on yourself, but in a good way* |
| 即时反馈 + 错误修正 | 错后立刻给正确答案和原因，能减少错误记忆固化 | 与测试效应研究一致；Duolingo/Anki 都采用 |
| 双编码 | 图 + 词 + 音多通道，比单文字更容易记 | Paivio 双编码理论；但图必须和词正确对应 |

## 3. 开源调度器选项

| 方案 | 地址 | 特点 | 适不适合当前项目 |
| --- | --- | --- | --- |
| Duolingo HLR | https://github.com/duolingo/halflife-regression | 官方、MIT、有数据和论文；需要训练/特征工程 | 适合下一版做“个性化半衰期”，不是直接拿来即用 |
| FSRS | https://github.com/open-spaced-repetition/fsrs4anki、https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler | 现代开源调度器，Anki 生态、基准测试；按 Again/Hard/Good/Easy 更新稳定度/难度 | 最适合替换当前固定盒子；需要把三键映射成评分 |
| Anki | https://github.com/ankitects/anki | 成熟开源 SRS，桌面/移动 | 可参考交互，不必嵌入 |

## 4. 当前原型已经做对的

- 检索练习：听音选义/选词、拼写、排序、连线、听写、填空、歌词填空，不是只看词。
- 间隔：Leitner 盒子 1/3/7/14/30/60 天；错词 5 分钟回队列。
- 交错：今日四关混合配对、混合题、歌词、错题；不是只玩一种。
- 即时反馈：答错显示正确答案 + 易混/词族/搭配/例句。
- 诊断：区分易混、多义/部分、拼写、听辨，而不是只记对错。
- 双编码：可视词有图位；抽象词走词根/搭配/例句。

## 5. 已接入 FSRS（本轮）

- `srs.js` 已按 FSRS 权重更新 stability/difficulty；三键映射 Again/Hard/Good/Easy，due 由 stability 计算；错词仍 5 分钟回队列。
- 详情显示 FSRS 稳定度；旧 box 字段保留用于掌握度和旧数据兼容。

## 6. 当前不足（诚实说）

- SRS 是**固定盒子 + 准确率**，不是 HLR/FSRS 那样的个性化半衰期；没有按每个词的历史动态估计“下次什么时候忘”。
- 没有 sense-level（多义词的每个义项单独排程），只有词级。
- 没有真正的口语评分/写作批改；这些不是当前静态前端能做的。
- 没有做 A/B 验证“三键 vs 四键”“固定盒子 vs FSRS”的效果。

## 6. 建议的下一步（按性价比）

1. **先保留现有四关/连线/听写**，它们已经符合测试效应和交错练习。
2. 把三键“认识/模糊/不认识”映射成 FSRS 的 Good/Hard/Again，用 `open-spaced-repetition/free-spaced-repetition-scheduler` 的公式替换固定盒子；保留错词 5 分钟回队列。
3. 用当前本地记录做小规模 A/B：固定盒子 vs FSRS，观察 7 天召回率，而不是只看 XP。
4. 如果要做 HLR，先收集至少几百条真实复习记录，再训练/校准；不要拿 Duolingo 的权重硬套 CET-4。
5. 看图选词等正确配图可访问后再做；不要用错图。

## 7. 一句话

Duolingo 值得抄的是**检索 + 间隔 + 交错 + 反馈**，以及它公开的 HLR 思路；不值得抄的是 hearts/XP 焦虑。测试形式可以多，但每次都必须让用户**从记忆里提取**，而不是只看一眼“认识/不认识”。
