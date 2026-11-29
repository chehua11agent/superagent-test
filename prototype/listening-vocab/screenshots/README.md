# 截图与对比证据

## 复现环境

- Chromium 1254（Playwright headless），`deviceScaleFactor: 1`。
- 桌面视口 **1440 × 1000**；移动视口 **390 × 844**。
- After 截图地址：`prototype/listening-vocab/?demo=1`，等待字体与布局稳定后截图。
- 截图日期：2026-11-28。

## Before / After

本 PR 没有「旧版听力练习页」——听力页是新增的。为了给出真实的 prior-state 视觉证据，Before 使用仓库里已有的上一版词汇实验：

- **Before**：PR #23「词汇实验室」词库页，分支 `agent/vocab-zork-survey-d095f2f9c772`，commit `dfc810a42218e3ff5f6ed3cbd1d9e4816cf77ef2` 的真实运行截图（不是本 PR 的代码，也不是 mockup）。
  - `before-lexicon-lab-wordbank-1440.png` / `before-lexicon-lab-wordbank-390.png`：从原始全页截图顶部裁到与 After 相同的视口，保留原图 `*-full.png` 以便核对。
- **After**：本 PR `prototype/listening-vocab/` 的本地练习页，`?demo=1` 演示进度。

**限制**：Before 是「上一版词汇实验」，不是同功能的旧版听力页；两者对比的是「上一版词汇 UI / 交互」与「新的听力优先练习页」，不是同一功能的像素级前后对比。这个限制在 PR 描述里也会写明。

## 文件

| 文件 | 内容 |
| --- | --- |
| `before-lexicon-lab-wordbank-1440.png` / `-390.png` | Before，PR #23 词库页（裁切到同视口） |
| `before-lexicon-lab-wordbank-1440-full.png` / `-390-full.png` | Before 原始全页，保留核对 |
| `after-home-1440.png` | After 首页，1440×1000 |
| `after-home-baseline-1440.png` | 快测完成后首页：显示「上次基线：约 1799 词」 |
| `after-sweep-intro-1440.png` | 快测入口：抽样 125 词 / 全量 2607 词 |
| `after-sweep-card-1440.png` | 快测卡片：只给单词 + 音标，认识 / 模糊 / 不认识 |
| `after-sweep-result-1440.png` | 快测结果：分层估算 + 95% 区间 + 分频段 |
| `after-home-full-1440.png` | After 首页全页（含主题包、方法说明） |
| `after-see-1440.png` | 听音看义：单词 + 词义 + 词根/搭配/例句 |
| `after-question-1440.png` | 听音选义题目态 |
| `after-feedback-1440.png` | 答错反馈 + 词 DNA |
| `after-order-1440.png` | 句子排序 |
| `after-match-1440.png` | 听音连线 |
| `after-dashboard-1440.png` | 掌握度面板 / 15 天节奏 / 学习材料覆盖 / 弱项诊断 / 配图覆盖 |
| `after-dashboard-coverage-1440.png` | 学习材料覆盖：2607 词 / 1987 讲义页 / 632 辨析组 / 16 词族 / 18 记忆卡 / 566 可配图 |
| `after-diagnosis-session-1440.png` | 易混词辨析：听发音，在 `aboard` / `abroad` 中选 |
| `after-diagnosis-feedback-1440.png` | 诊断反馈：显示「你选的是 X」+ 多义/词根/搭配/例句 |
| `after-detail-focus-1440.png` | 词库详情：错词警告 + 易混辨析/重点讲解 |
| `after-library-focus-1440.png` | 搜索 aboard：命中并显示易混辨析 |
| `after-library-handout-1440.png` | 词库「讲义覆盖」筛选，显示讲义页码 |
| `after-detail-family-1440.png` | 词族块：同族词、词性、词义 + 练这个词族 |
| `after-family-question-1440.png` | 词族/词形题：从同族词里选目标词义 |
| `after-contrast-1440.png` | 近义辨析库：632 组，集中对比用法与例句 |
| `after-contrast-question-1440.png` | 近义辨析题：例句填空选词 |
| `after-culture-detail-1440.png` | 详情：流行文化联想（gear ↔ Metal Gear） |
| `after-session-back-1440.png` | 训练头部「↩ 上一题」撤销上一次作答 |
| `after-quick-1440.png` | 速认模式：一张卡一个词，1/2/3 三键 |
| `after-playlists-1440.png` | 听歌学词：用户网易云「真好」+ QQ 歌单 |
| `after-song-context-1440.png` | 对应词详情：歌曲封面 + 命中的单行歌词 + 词义 |
| `after-test-hub-1440.png` | 速测中心：抽样/全量/三种连线/歌词填空 |
| `after-song-quiz-1440.png` | 歌词填空题 |
| `after-today-matching-1440.png` | 今日测验第 1 关：6 组连线 |
| `after-today-done-1440.png` | 今日四关完成页 |
| `after-double-match-1440.png` | 双连线：英文 + 读音 + 中文 |
| `after-contrast-match-1440.png` | 相近词配对：英文词 ↔ 用法区别 |
| `after-custom-test-1440.png` | 自定义测验：题型/题量/热身 |
| `after-contrast-fixed-1440.png` | 辨析词横向排版（不再竖排拼写） |
| `after-library-1440.png` | 2607 词库 |
| `after-settings-sync-1440.png` | 设置页：导出/导入进度文件、生成/导入同步码 |
| `after-home-390.png` | After 移动端首页 |
| `after-session-390.png` | After 移动端题目 |

## 说明

- 页面里的 `?demo=1` 只生成浏览器本地演示进度，不上传数据。
- 截图中的语音按钮处于未播放状态；headless 环境没有英文语音，所以设置页会显示「系统默认（未发现英文语音）」，这不是 bug。
- 配图位使用 emoji/视觉占位；正式图库尚未接入。
