#!/usr/bin/env node
// 从 ECDICT 的 CET-4 2607 子集 + 人工种子课包，重建听力词汇数据与原型 data.js。
//
// 输入（全部在仓库内，可离线重建）：
//   data/cet4-listening/source/ecdict-core.json   ECDICT 子集（MIT）
//   data/cet4-listening/source/wordroots.json     ECDICT wordroot 子集
//   data/cet4-listening/source/synonyms.json      ECDICT resemble 子集
//   data/cet4-listening/lessons/*.json            人工精讲的种子课包
//
// 输出：
//   data/cet4-listening/words.json
//   data/cet4-listening/visual-coverage.json
//   prototype/listening-vocab/data.js
//
// 运行：node scripts/build-cet4-listening-data.mjs

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data/cet4-listening');
const PROTOTYPE = join(ROOT, 'prototype/listening-vocab');

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

const POS_RE = /^(vt|vi|v|n|a|adj|adv|ad|prep|conj|pron|num|art|interj|aux)\.\s*/i;
const DOMAIN_RE = /^\[[^\]]+\]\s*/;
const BREAK_RE = /\\n/g;

function normalizePos(raw) {
  const m = (raw || '').match(POS_RE);
  if (!m) return '';
  const p = m[1].toLowerCase();
  if (p === 'a' || p === 'adj' || p === 'ad') return 'adj.';
  if (p === 'vt' || p === 'vi' || p === 'v' || p === 'aux') return 'v.';
  return `${p}.`;
}

function cleanMeaning(raw) {
  const lines = (raw || '')
    .replace(BREAK_RE, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !DOMAIN_RE.test(line));

  const pos = normalizePos(lines[0] || '');
  const senses = [];
  for (const line of lines) {
    const body = line.replace(POS_RE, '').replace(DOMAIN_RE, '').trim();
    for (const part of body.split(/[，,；;、/]/)) {
      const sense = part.replace(/^\[[^\]]+\]\s*/, '').trim();
      if (sense && !/^\[[^\]]+\]$/.test(sense) && !senses.includes(sense)) senses.push(sense);
    }
  }

  const short = senses.slice(0, 3).join('；');
  return {
    pos,
    meaning: short || (raw || '').replace(/\s+/g, ' ').slice(0, 40),
    meaningFull: (raw || '').replace(BREAK_RE, '\n').replace(/\n+/g, ' / ').trim()
  };
}

const ABSTRACT_HINTS = [
  '抽象', '概念', '思想', '主义', '理论', '政策', '制度', '关系', '能力', '质量', '状态',
  '过程', '程度', '原因', '结果', '方法', '方式', '目的', '意义', '价值', '影响', '作用',
  '责任', '权利', '义务', '趋势', '观点', '态度', '心理', '经济', '文化', '管理', '发展',
  '变化', '增加', '减少', '改善', '提供', '需要', '允许', '建议', '决定', '认为', '表示',
  '包括', '属于', '可能', '应该', '必须', '机会', '挑战', '问题', '优势', '劣势', '经验',
  '知识', '信息', '服务', '商业', '法律', '政治', '历史', '艺术', '文学', '语言', '教育',
  '科学', '技术', '工程', '农业', '工业', '能源', '消费', '生产', '贸易', '金融', '投资',
  '预算', '收入', '支出', '利润', '成本', '价格', '数量', '比例', '增长', '下降', '竞争',
  '合作', '沟通', '交流', '社区', '群体', '传统', '习俗', '信仰', '宗教', '道德', '伦理',
  '公平', '平等', '自由', '规则', '标准', '目标', '计划', '策略', '步骤', '阶段', '效果',
  '效率', '技能', '研究', '创新', '进步', '趋势', '未来', '风险', '安全', '幸福', '动机',
  '情绪', '精神', '意识', '记忆', '想象', '判断', '选择', '支持', '反对', '帮助', '保护',
  '控制', '改变', '影响', '产生', '形成', '实现', '完成', '开始', '结束', '继续', '停止'
];

const VISUAL_CATEGORIES = {
  person: ['人', '男人', '女人', '孩子', '儿童', '朋友', '家庭', '父母', '父亲', '母亲', '兄弟', '姐妹', '医生', '护士', '学生', '教师', '老师', '教授', '工人', '农民', '士兵', '警察', '律师', '经理', '老板', '雇主', '雇员', '职员', '顾客', '邻居', '陌生人', '乘客', '旅客', '游客', '病人', '志愿者', '候选人', '毕业生', '主持人', '演员', '歌手', '作家', '画家', '科学家', '工程师', '司机', '服务员', '婴儿', '男孩', '女孩', '青年', '老人'],
  body: ['头', '脸', '眼睛', '眼', '耳朵', '耳', '鼻子', '鼻', '嘴', '口', '手', '手臂', '臂', '腿', '脚', '心脏', '心', '血', '血液', '皮肤', '骨', '骨头', '肌肉', '头发', '牙', '舌头', '喉咙', '胃', '肺', '大脑', '脑'],
  animal: ['动物', '狗', '猫', '鸟', '鱼', '马', '牛', '羊', '猪', '鸡', '鸭', '昆虫', '蛇', '象', '狮', '虎', '熊', '兔', '鼠', '猴', '鲸', '蜜蜂', '蝴蝶', '蚂蚁', '宠物', '牲畜'],
  plant: ['植物', '树', '树木', '花', '草', '叶', '叶子', '根', '种子', '森林', '作物', '庄稼', '水果', '蔬菜', '玫瑰', '松树', '竹子'],
  food: ['食物', '食品', '饭', '米饭', '面包', '肉', '牛肉', '猪肉', '水果', '蔬菜', '牛奶', '咖啡', '茶', '酒', '糖', '盐', '汤', '蛋糕', '巧克力', '早餐', '午餐', '晚餐', '饮料'],
  clothing: ['衣服', '服装', '外套', '衬衫', '裙', '裤子', '鞋', '帽', '手套', '围巾', '口袋', '纽扣', '领带', '西装', '制服', '毛衣', '大衣'],
  home: ['家具', '桌子', '桌', '椅子', '椅', '床', '门', '窗', '窗户', '厨房', '浴室', '房间', '房子', '灯', '镜子', '沙发', '地毯', '冰箱', '炉', '墙', '屋顶', '花园', '院子'],
  place: ['建筑', '学校', '医院', '银行', '商店', '市场', '车站', '机场', '公园', '图书馆', '博物馆', '教堂', '工厂', '办公室', '实验室', '校园', '宿舍', '教室', '餐厅', '酒店', '宾馆', '剧院', '体育馆', '广场', '街道', '桥', '港口', '村庄', '城市', '国家', '农场', '监狱', '法庭', '邮局', '书店', '药房', '停车场', '目的地'],
  transport: ['汽车', '火车', '飞机', '船', '自行车', '公交', '地铁', '卡车', '出租车', '道路', '公路', '站台', '航班', '铁路', '轮胎', '发动机', '驾驶', '飞行', '航行', '旅程', '行李', '护照', '票'],
  device: ['工具', '机器', '设备', '仪器', '电脑', '计算机', '手机', '电话', '相机', '照相机', '电视', '收音机', '刀', '锤', '钥匙', '笔', '纸', '书', '地图', '包', '箱子', '屏幕', '键盘', '鼠标', '打印机', '电池', '芯片', '软件', '硬件', '网络', '数据', '系统', '引擎', '杠杆', '显微镜', '望远镜', '装置'],
  nature: ['太阳', '月亮', '星', '星星', '云', '雨', '雪', '风', '雷', '闪电', '山', '河', '湖', '海', '海洋', '岛', '森林', '沙漠', '土壤', '土地', '空气', '天气', '气候', '季节', '温度', '火', '水', '岩石', '石', '沙', '冰', '雾', '彩虹', '自然', '环境', '污染', '行星', '地球', '宇宙', '大气'],
  sport: ['运动', '球', '比赛', '游泳', '跑', '跳', '骑', '音乐', '舞蹈', '电影', '游戏', '旅行', '野餐', '钓鱼', '滑雪', '网球', '足球', '篮球', '棒球', '高尔夫', '训练', '锻炼'],
  action: ['走', '跑', '跳', '坐', '站', '躺', '拿', '放', '推', '拉', '打', '切', '吃', '喝', '笑', '哭', '看', '听', '说', '读', '写', '画', '唱', '舞', '爬', '游泳', '飞', '骑', '开车', '搬运', '扔', '接', '打开', '关闭', '触摸', '拥抱', '握手', '抢', '踢', '扔'],
  emotion: ['高兴', '快乐', '悲伤', '难过', '生气', '愤怒', '害怕', '恐惧', '惊讶', '爱', '恨', '哭', '表情', '情绪', '情感', '心情'],
  color: ['颜色', '红', '蓝', '绿', '黄', '黑', '白', '紫', '橙', '灰', '棕', '粉', '红色', '蓝色', '绿色', '黄色', '黑色', '白色', '紫色', '橙色', '灰色', '棕色', '粉色', '圆形', '方形', '长方形', '正方形', '三角形', '弯曲']
};

const THEME_KEYWORDS = {
  campus: ['学校', '学习', '课程', '学生', '教师', '老师', '教授', '考试', '作业', '大学', '校园', '教育', '研究', '图书馆', '实验室', '学期', '毕业', '奖学金', '论文', '讲座', '课堂', '同学', '学院', '系', '专业'],
  work: ['工作', '职业', '雇', '公司', '办公', '薪', '面试', '简历', '合同', '谈判', '同事', '经理', '生意', '商业', '客户', '员工', '退休', '招聘', '申请', '实习', '资格', '事业', '雇主', '雇员', '老板'],
  travel: ['旅行', '旅游', '出行', '交通', '汽车', '飞机', '火车', '船', '机场', '车站', '酒店', '行李', '护照', '预订', '目的地', '出发', '到达', '旅程', '票', '站台', '换乘', '住宿', '国外'],
  health: ['健康', '疾病', '医疗', '医生', '病人', '医院', '药', '治疗', '压力', '心理', '情绪', '焦虑', '信心', '态度', '行为', '锻炼', '饮食', '睡眠', '受伤', '恢复', '平衡'],
  environment: ['环境', '自然', '污染', '气候', '资源', '能源', '保护', '生态', '地球', '森林', '海洋', '动物', '植物', '农业', '大气', '行星', '可持续', '消耗'],
  tech: ['技术', '科技', '电脑', '网络', '数据', '设备', '软件', '系统', '数字', '手机', '屏幕', '信息', '通信', '媒体', '程序', '机器', '电子'],
  society: ['社会', '社区', '文化', '人群', '关系', '沟通', '志愿', '平等', '多样', '群体', '公众', '传统', '价值', '态度', '行为']
};

function visualKind(category) {
  if (category === 'action' || category === 'sport') return 'action';
  if (category === 'emotion') return 'scene';
  if (category === 'place' || category === 'nature' || category === 'transport') return 'scene';
  return 'object';
}

const LOOSE_CATEGORIES = new Set(['person', 'body', 'animal', 'plant', 'food', 'clothing', 'home', 'place', 'transport', 'device', 'nature', 'sport']);

function classifyVisual(pos, meaning, definition) {
  const text = `${meaning} ${definition}`;
  const segments = meaning.split(/[；,，、/]/).map((s) => s.trim()).filter(Boolean);
  let best = { category: 'concept', score: 0 };
  for (const [category, words] of Object.entries(VISUAL_CATEGORIES)) {
    let hits = 0;
    for (const w of words) {
      if ((category === 'person' || category === 'body') && w.length === 1) continue;
      if (LOOSE_CATEGORIES.has(category)) {
        if (text.includes(w)) hits += 1;
      } else if (segments.some((seg) => seg.includes(w))) {
        hits += 1;
      }
    }
    if (!hits) continue;
    const posBonus = pos === 'n.' ? 1 : 0;
    const score = hits * 2 + posBonus;
    if (score > best.score) best = { category, score };
  }
  let abstractHits = 0;
  for (const w of ABSTRACT_HINTS) if (meaning.includes(w)) abstractHits += 1;
  const posEligible = /^(n|v|adj)\./.test(pos) || /^(n\/v|v\/n|n\/adj|adj\/n)\.?/.test(pos);
  const finalScore = best.score - abstractHits * 1.5;
  const visual = posEligible && finalScore >= 1.5 && best.category !== 'concept';
  return {
    visual,
    category: visual ? best.category : 'concept',
    score: Number(finalScore.toFixed(2))
  };
}

function classifyTheme(meaning) {
  let best = { theme: 'general', score: 0 };
  for (const [theme, words] of Object.entries(THEME_KEYWORDS)) {
    let score = 0;
    for (const w of words) if (meaning.includes(w)) score += 1;
    if (score > best.score) best = { theme, score };
  }
  return best.score ? best.theme : 'general';
}

function buildRootMap(rootRecords) {
  const map = new Map();
  const grammarSuffix = /^-(er|or|ar|al|y|ate|tion|sion|ment|ness|ity|ance|ence|ship|ist|ism|able|ible|ful|less|ly|ous|ive|ize|ise|ify|en|ing|ed|s|es|est)$/i;
  const generic = /^(a|an|be|de|di|dis|en|em|ex|in|im|pre|pro|re|un|con|com|sub|sur|sus|per|ob|ad|ab|ac|af|ag|al|ap|ar|as|at|trans|inter|intra|intro|circum|contra|counter|extra|fore|hyper|hypo|il|ir|macro|mal|meta|micro|mono|multi|neo|non|out|over|poly|post|pseudo|retro|semi|super|sup|tele|tri|ultra|under|uni|vice)-\d*$/;

  for (const rec of rootRecords) {
    const keys = (rec.root || []).filter((key) => key && key.length >= 3 && !grammarSuffix.test(key) && !generic.test(key));
    if (!keys.length) continue;
    for (const example of rec.example || []) {
      const word = example.toLowerCase();
      const list = map.get(word) || [];
      list.push({
        roots: keys,
        meaning: rec.meaning || '',
        origin: rec.origin || ''
      });
      map.set(word, list);
    }
  }
  return map;
}

function buildSynonymMap(groups, coreSet) {
  const map = new Map();
  for (const group of groups) {
    const syns = (group.synonyms || []).filter((w) => coreSet.has(w.toLowerCase()));
    if (syns.length < 2) continue;
    for (const word of syns) {
      const list = map.get(word.toLowerCase()) || [];
      list.push({
        synonyms: syns.filter((w) => w.toLowerCase() !== word.toLowerCase()),
        description: group.description || ''
      });
      map.set(word.toLowerCase(), list);
    }
  }
  return map;
}

function pickSynonymGroup(word, groups) {
  const candidates = groups || [];
  if (!candidates.length) return { synonyms: [], description: '' };
  candidates.sort((a, b) => b.synonyms.length - a.synonyms.length);
  return candidates[0];
}

function examPriority(rank, handoutPage, seed) {
  let value;
  if (!rank) value = 0.15;
  else if (rank <= 1000) value = 1;
  else if (rank <= 2000) value = 0.85;
  else if (rank <= 3000) value = 0.7;
  else if (rank <= 5000) value = 0.5;
  else if (rank <= 8000) value = 0.3;
  else value = 0.15;
  if (handoutPage) value += 0.05;
  if (seed) value += 0.05;
  return Math.min(1, Math.round(value * 100) / 100);
}

function bandOf(rank) {
  if (!rank) return 5;
  if (rank <= 1500) return 1;
  if (rank <= 3000) return 2;
  if (rank <= 4500) return 3;
  if (rank <= 6000) return 4;
  return 5;
}

const core = await readJson(join(DATA, 'source/ecdict-core.json'));
const rootRecords = await readJson(join(DATA, 'source/wordroots.json'));
const synonymGroups = await readJson(join(DATA, 'source/synonyms.json'));
const lessonFiles = (await readdir(join(DATA, 'lessons'))).filter((f) => f.endsWith('.json')).sort();
const lessons = [];
for (const file of lessonFiles) lessons.push(await readJson(join(DATA, 'lessons', file)));
let focus = { pairs: [], notes: {} };
try {
  focus = await readJson(join(DATA, 'focus.json'));
} catch {
  focus = { pairs: [], notes: {} };
}
const focusPairs = Array.isArray(focus.pairs) ? focus.pairs : [];
const focusNotes = focus.notes && typeof focus.notes === 'object' ? focus.notes : {};
let handout = { words: {} };
try {
  handout = await readJson(join(DATA, 'handout-map.json'));
} catch {
  handout = { words: {} };
}
const handoutPages = handout.words && typeof handout.words === 'object' ? handout.words : {};
let families = [];
try {
  const familyDoc = await readJson(join(DATA, 'families.json'));
  families = Array.isArray(familyDoc.families) ? familyDoc.families : [];
} catch {
  families = [];
}
const familyByWord = new Map();
for (const family of families) {
  for (const member of family.members || []) familyByWord.set(String(member.word).toLowerCase(), { id: family.id, title: family.title });
}
let contrast = { groups: [] };
try {
  contrast = await readJson(join(DATA, 'contrast.json'));
} catch {
  contrast = { groups: [] };
}
const contrastGroups = Array.isArray(contrast.groups) ? contrast.groups : [];
let culture = {};
try {
  culture = await readJson(join(DATA, 'culture.json'));
} catch {
  culture = {};
}
const cultureWords = culture && typeof culture === 'object' ? culture : {};
let playlistDoc = { playlists: [] };
try {
  playlistDoc = await readJson(join(DATA, 'playlists.json'));
} catch {
  playlistDoc = { playlists: [] };
}
const playlists = Array.isArray(playlistDoc.playlists) ? playlistDoc.playlists : [];
let common = { words: [] };
try {
  common = await readJson(join(DATA, 'common-words.json'));
} catch {
  common = { words: [] };
}
const commonWords = Array.isArray(common.words) ? common.words : [];
let inflections = { words: {} };
try {
  inflections = await readJson(join(DATA, 'inflections.json'));
} catch {
  inflections = { words: {} };
}
const inflectionWords = inflections.words && typeof inflections.words === 'object' ? inflections.words : {};

const coreSet = new Set(core.map((entry) => entry.w.toLowerCase()));
const rootMap = buildRootMap(rootRecords);
const synonymMap = buildSynonymMap(synonymGroups, coreSet);
const lessonMap = new Map();
for (const lesson of lessons) {
  for (const word of lesson.words) lessonMap.set(word.word.toLowerCase(), { lesson, word });
}

const words = core.map((entry) => {
  const id = entry.w.toLowerCase();
  const cleaned = cleanMeaning(entry.m);
  const lesson = lessonMap.get(id);
  const rootCandidates = (rootMap.get(id) || []).slice(0, 2).map((r) => ({
    form: r.roots.join(' / '),
    meaning: r.meaning,
    origin: r.origin
  }));
  const synonym = pickSynonymGroup(id, synonymMap.get(id));
  const visual = classifyVisual(lesson?.word.pos || cleaned.pos, lesson?.word.meaning || cleaned.meaning, entry.d);

  const word = {
    id,
    word: entry.w,
    phonetic: (entry.p || '').replace(/'/g, 'ˈ').replace(/,/g, 'ˌ'),
    pos: lesson?.word.pos || cleaned.pos || 'other',
    meaning: lesson?.word.meaning || cleaned.meaning,
    meaningFull: cleaned.meaningFull,
    definition: entry.d || '',
    freqRank: entry.f || 0,
    band: bandOf(entry.f),
    tags: entry.g || [],
    collins: entry.c || 0,
    oxford: entry.o || 0,
    root: lesson ? { form: lesson.word.root, note: lesson.word.rootNote } : rootCandidates[0] || null,
    roots: rootCandidates,
    synonyms: lesson?.word.synonyms || synonym.synonyms,
    synonymGroup: synonym.description,
    collocations: lesson?.word.collocations || [],
    examples: lesson?.word.examples || [],
    visual: lesson?.word.visual || { kind: visual.visual ? visualKind(visual.category) : 'abstract', category: visual.category },
    visualScore: visual.score,
    theme: lesson ? lesson.id : classifyTheme(cleaned.meaning),
    lesson: lesson?.lesson.id || null,
    handoutPage: handoutPages[id] || null,
    family: familyByWord.get(id) || null,
    culture: cultureWords[id] || null,
    forms: inflectionWords[id] || [],
    focus: {
      pairs: focusPairs.filter((pair) => (pair.words || []).map((w) => w.toLowerCase()).includes(id)).map((pair) => pair.id),
      note: focusNotes[id] || null
    },
    seed: Boolean(lesson)
  };
  return word;
});

const canonicalCategory = (category) => {
  if (['paper', 'award', 'calendar', 'money', 'document', 'growth'].includes(category)) return 'object';
  if (['hotel', 'building', 'station', 'location'].includes(category)) return 'place';
  if (['people'].includes(category)) return 'person';
  if (['space'].includes(category)) return 'nature';
  if (['technology', 'screen'].includes(category)) return 'device';
  if (['travel'].includes(category)) return 'transport';
  return category || 'concept';
};

for (const word of words) {
  word.examPriority = examPriority(word.freqRank, word.handoutPage, word.seed);
  word.priorityLabel = word.examPriority >= 0.75 ? 'high' : word.examPriority >= 0.45 ? 'mid' : 'low';
}

const highCount = words.filter((word) => word.examPriority >= 0.75).length;
const seedWords = words.filter((w) => w.seed);
const visualWords = words.filter((w) => w.visual?.kind !== 'abstract');
const directCount = visualWords.length;
const sceneTarget = Math.round(words.length * 0.4);
const sceneCandidates = words
  .filter((w) => w.visual?.kind === 'abstract' && w.freqRank > 0 && w.freqRank <= 4500 && /^(n|v|adj)\.?/.test(w.pos))
  .sort((a, b) => a.freqRank - b.freqRank)
  .slice(0, Math.max(0, sceneTarget - directCount));
const sceneSet = new Set(sceneCandidates.map((w) => w.id));
for (const word of words) {
  word.visualTier = word.seed && word.visual?.kind !== 'abstract' ? 'direct' : sceneSet.has(word.id) ? 'scene' : word.visual?.kind !== 'abstract' ? 'direct' : 'abstract';
}

const byCategory = {};
for (const word of visualWords) {
  const key = canonicalCategory(word.visual.category);
  byCategory[key] = (byCategory[key] || 0) + 1;
}
const byPos = {};
const byBand = {};
for (const word of words) {
  const pos = word.pos || 'other';
  byPos[pos] = (byPos[pos] || 0) + 1;
  byBand[`band${word.band}`] = (byBand[`band${word.band}`] || 0) + 1;
}
const sampleByCategory = {};
for (const word of seedWords.filter((entry) => entry.visual?.kind !== 'abstract')) {
  const category = canonicalCategory(word.visual.category);
  if (!sampleByCategory[category]) sampleByCategory[category] = [];
  if (sampleByCategory[category].length < 8) sampleByCategory[category].push(word.word);
}

const coverage = {
  generatedAt: new Date().toISOString().slice(0, 10),
  total: words.length,
  visualizable: directCount,
  sceneCandidates: sceneCandidates.length,
  budgetTotal: directCount + sceneCandidates.length,
  budgetRatio: Number(((directCount + sceneCandidates.length) / words.length).toFixed(4)),
  ratio: Number((visualWords.length / words.length).toFixed(4)),
  seedTotal: seedWords.length,
  seedVisualizable: seedWords.filter((w) => w.visual?.kind !== 'abstract').length,
  byCategory,
  byPos,
  byBand,
  sampleByCategory,
  method: '基于 ECDICT 词性与中英文释义的具体名词/动作/自然场景关键词打分，得到可直接描绘的词；再从高频抽象词中按频段补足到 40% 预算，作为需要场景化/隐喻化美术方向的候选。聚合比例用于估算工作量；逐词 visual 标记是启发式的，只有 72 个种子词经过人工确认，不能直接当最终配图清单。',
  limits: [
    '启发式分类会漏掉需要文化语境的词（如 campus、deadline 的视觉转喻），也会误判多义词。',
    '可直接描绘约 22%；把高频抽象词的场景化候选算上，配图预算约 40%。候选词必须人工复核后才能进入最终图库。',
    '配图只覆盖可视词；抽象词走词根 + 搭配 + 例句的“词 DNA”卡片。'
  ]
};

const wordsDocument = {
  meta: {
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    coreCount: words.length,
    seedCount: seedWords.length,
    highCount,
    selection: '公开 CET-4 2607 词表作为选词键；释义、词性、词频、词根与同义组来自 ECDICT（MIT）。词表本身为事实性清单，不复制第三方站点释义。',
    sources: [
      'ECDICT (https://github.com/skywind3000/ECDICT), MIT License',
      'CET-4 2607 词表（用于选词，词条为公开考试词表）'
    ],
    schema: '见 data/cet4-listening/README.md'
  },
  packs: lessons.map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
    subtitle: lesson.subtitle,
    emoji: lesson.emoji,
    color: lesson.color,
    words: lesson.words.map((w) => w.word.toLowerCase())
  })),
  focus,
  families,
  contrast,
  culture,
  inflections,
  common,
  playlists,
  handout: {
    source: handout.source || '',
    matchedCore: Object.keys(handoutPages).length,
    coreTotal: words.length,
    coverageRatio: Object.keys(handoutPages).length / Math.max(1, words.length)
  },
  words
};

const wordsJson = `{\n  "meta": ${JSON.stringify(wordsDocument.meta, null, 2).replace(/\n/g, '\n  ')},\n  "packs": ${JSON.stringify(wordsDocument.packs, null, 2).replace(/\n/g, '\n  ')},\n  "focus": ${JSON.stringify(wordsDocument.focus, null, 2).replace(/\n/g, '\n  ')},\n  "families": ${JSON.stringify(wordsDocument.families, null, 2).replace(/\n/g, '\n  ')},\n  "contrast": ${JSON.stringify(wordsDocument.contrast).replace(/\n/g, '\n  ')},\n  "culture": ${JSON.stringify(wordsDocument.culture, null, 2).replace(/\n/g, '\n  ')},\n  "inflections": ${JSON.stringify(wordsDocument.inflections).replace(/\n/g, '\n  ')},\n  "common": ${JSON.stringify(wordsDocument.common).replace(/\n/g, '\n  ')},\n  "playlists": ${JSON.stringify(wordsDocument.playlists, null, 2).replace(/\n/g, '\n  ')},\n  "handout": ${JSON.stringify(wordsDocument.handout, null, 2).replace(/\n/g, '\n  ')},\n  "words": [\n${words.map((word) => `    ${JSON.stringify(word)}`).join(',\n')}\n  ]\n}\n`;
await writeFile(join(DATA, 'words.json'), wordsJson);
await writeFile(join(DATA, 'visual-coverage.json'), `${JSON.stringify(coverage, null, 2)}\n`);

const compactCore = words.map((w) => ({
  w: w.word,
  p: w.phonetic,
  m: w.meaning,
  pos: w.pos,
  f: w.freqRank,
  b: w.band,
  t: w.theme,
  v: w.visual?.kind !== 'abstract',
  c: w.visual?.category || 'concept',
  hp: w.handoutPage || null,
  fam: w.family ? w.family.id : null,
  cul: w.culture || null,
  forms: w.forms || [],
  ep: w.examPriority,
  pl: w.priorityLabel,
  tier: w.visualTier
}));

const dataJs = `// 由 scripts/build-cet4-listening-data.mjs 生成，请勿手改。
// 数据来源：ECDICT (MIT) + data/cet4-listening/lessons。
window.LISTENING_DATA = ${JSON.stringify({
  meta: {
    coreCount: words.length,
    seedCount: seedWords.length,
    highCount,
    coverage: { total: coverage.total, visualizable: coverage.visualizable, ratio: coverage.ratio, sceneCandidates: coverage.sceneCandidates, budgetRatio: coverage.budgetRatio },
    generatedAt: coverage.generatedAt,
    packs: lessons.map((l) => ({ id: l.id, title: l.title, subtitle: l.subtitle, emoji: l.emoji, color: l.color, count: l.words.length })),
    focus: { pairs: focusPairs.length, notes: Object.keys(focusNotes).length },
    families: families.length,
    contrastGroups: contrastGroups.length,
    cultureCount: Object.keys(cultureWords).length,
    playlistCount: playlists.length,
    commonCount: commonWords.length,
    inflectedCount: Object.keys(inflectionWords).length,
    handout: { matchedCore: Object.keys(handoutPages).length, coverageRatio: Object.keys(handoutPages).length / Math.max(1, words.length) }
  },
  core: compactCore,
  focus,
  families,
  contrast,
  culture,
  inflections,
  common,
  playlists,
  packs: lessons.map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
    subtitle: lesson.subtitle,
    emoji: lesson.emoji,
    color: lesson.color,
    words: lesson.words.map((w) => {
      const merged = words.find((x) => x.id === w.word.toLowerCase());
      return {
        w: merged.word,
        p: merged.phonetic,
        pos: merged.pos,
        m: merged.meaning,
        f: merged.freqRank,
        b: merged.band,
        t: merged.theme,
        root: merged.root,
        collocations: merged.collocations,
        examples: merged.examples,
        synonyms: merged.synonyms,
        visual: merged.visual
      };
    })
  }))
})};
`;

await writeFile(join(PROTOTYPE, 'data.js'), dataJs);

console.log(`words: ${words.length}, seed: ${seedWords.length}`);
console.log(`visual direct: ${directCount} (${(coverage.ratio * 100).toFixed(1)}%), scene candidates: ${sceneCandidates.length}, budget: ${(coverage.budgetRatio * 100).toFixed(1)}%`);
console.log('focus: pairs', focusPairs.length, 'notes', Object.keys(focusNotes).length);
console.log('handout matched', Object.keys(handoutPages).length);
console.log('families', families.length);
console.log('contrast groups', contrastGroups.length);
console.log('culture words', Object.keys(cultureWords).length);
console.log('playlists', playlists.length);
console.log('common words', commonWords.length);
console.log('high priority', highCount);
console.log('categories:', byCategory);
console.log('wrote words.json, visual-coverage.json, prototype/listening-vocab/data.js');
