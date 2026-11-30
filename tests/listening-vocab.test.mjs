import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

globalThis.window = globalThis;
await import('../prototype/listening-vocab/data.js');
await import('../prototype/listening-vocab/srs.js');
await import('../prototype/listening-vocab/questions.js');

const SRS = globalThis.ListeningSRS;
const Q = globalThis.ListeningQuestions;
const DATA = globalThis.LISTENING_DATA;
const wordsDoc = JSON.parse(await readFile(new URL('../data/cet4-listening/words.json', import.meta.url), 'utf8'));
const coverage = JSON.parse(await readFile(new URL('../data/cet4-listening/visual-coverage.json', import.meta.url), 'utf8'));

const DAY = 24 * 60 * 60 * 1000;

test('词库契约：2607 个唯一核心词，字段齐全', () => {
  assert.equal(wordsDoc.words.length, 2607);
  assert.equal(new Set(wordsDoc.words.map((word) => word.id)).size, 2607);
  for (const word of wordsDoc.words) {
    assert.ok(word.word, `${word.id} word`);
    assert.ok(word.phonetic, `${word.id} phonetic`);
    assert.ok(word.meaning, `${word.id} meaning`);
    assert.ok(word.pos, `${word.id} pos`);
    assert.ok(word.visual && word.visualTier, `${word.id} visual`);
  }
});

test('种子课包：6 个主题 × 12 词，精讲字段完整', () => {
  assert.equal(wordsDoc.packs.length, 6);
  assert.equal(wordsDoc.packs.reduce((sum, pack) => sum + pack.words.length, 0), 72);
  const seed = wordsDoc.words.filter((word) => word.seed);
  assert.equal(seed.length, 72);
  for (const pack of wordsDoc.packs) {
    assert.equal(pack.words.length, 12);
    assert.equal(new Set(pack.words).size, 12);
  }
  for (const word of seed) {
    assert.equal(word.collocations.length, 2, `${word.id} collocations`);
    assert.ok(word.examples.length >= 1, `${word.id} examples`);
    assert.ok(word.examples[0].en.toLowerCase().includes(word.word.toLowerCase()), `${word.id} example contains word`);
    assert.ok(word.examples[0].zh, `${word.id} example zh`);
    assert.ok(word.synonyms.length >= 1, `${word.id} synonyms`);
    assert.ok(word.root.form, `${word.id} root form`);
    assert.ok(word.root.note, `${word.id} root note`);
    assert.ok(['object', 'scene', 'action', 'place', 'abstract'].includes(word.visual.kind), `${word.id} visual kind`);
  }
  const visualSeed = seed.filter((word) => word.visual.kind !== 'abstract').length;
  assert.ok(visualSeed / seed.length >= 0.3 && visualSeed / seed.length <= 0.5, `seed visual ratio ${visualSeed}/${seed.length}`);
});

test('讲义索引：1987 个核心词有页码，覆盖约 76%', () => {
  assert.equal(wordsDoc.handout.matchedCore, 1987);
  assert.ok(wordsDoc.handout.coverageRatio > 0.75 && wordsDoc.handout.coverageRatio < 0.77);
  assert.equal(wordsDoc.words.filter((word) => word.handoutPage).length, 1987);
  assert.equal(wordsDoc.words.find((word) => word.id === 'aboard').handoutPage, 185);
});

test('考试频率权重：972 个高频词，所有词都有权重/标签', () => {
  assert.equal(wordsDoc.meta.highCount, 972);
  assert.equal(wordsDoc.words.filter((word) => typeof word.examPriority === 'number').length, 2607);
  assert.equal(wordsDoc.words.filter((word) => word.priorityLabel === 'high').length, 972);
  for (const word of wordsDoc.words) assert.ok(['high', 'mid', 'low'].includes(word.priorityLabel));
});

test('配图覆盖：直接可画 + 场景候选 = 40% 预算，且低于全库', () => {
  assert.equal(coverage.total, 2607);
  assert.ok(coverage.visualizable > 0);
  assert.ok(coverage.sceneCandidates > 0);
  assert.equal(coverage.visualizable + coverage.sceneCandidates, 1043);
  assert.ok(Math.abs(coverage.budgetRatio - 0.4) < 0.001);
  assert.ok(coverage.ratio < coverage.budgetRatio);
});

test('SRS：错词优先、到期优先、掌握词降权', () => {
  const state = SRS.createState(1000);
  const now = 10 * DAY;
  SRS.review(state, 'wrong', false, { now: now - 10 * 60 * 1000, type: 'meaning' });
  SRS.review(state, 'due', true, { now: now - 3 * DAY, type: 'meaning' });
  const wrongWeight = SRS.weightFor(SRS.wordState(state, 'wrong'), now);
  const dueWeight = SRS.weightFor(SRS.wordState(state, 'due'), now);
  const mastered = { box: 6, due: now + 100 * DAY, seen: 10, correct: 9, wrong: 0, streak: 5 };
  const masteredWeight = SRS.weightFor(mastered, now);
  assert.ok(wrongWeight > dueWeight, `${wrongWeight} > ${dueWeight}`);
  assert.ok(dueWeight > masteredWeight, `${dueWeight} > ${masteredWeight}`);
});

test('SRS：答错 5 分钟回队列，答对按 FSRS 升档', () => {
  const state = SRS.createState(0);
  const now = 1_000_000;
  const wrong = SRS.review(state, 'alpha', false, { now, type: 'spelling' });
  assert.equal(wrong.box, 0);
  assert.equal(wrong.wrong, 1);
  assert.equal(wrong.due, now + SRS.WRONG_RETRY_MS);
  const wrongSnapshot = { ...wrong };
  const correct = SRS.review(state, 'alpha', true, { now, type: 'spelling' });
  assert.equal(correct.box, 1);
  assert.equal(correct.streak, 1);
  assert.ok(correct.fsrs && correct.fsrs.stability > 0);
  assert.equal(correct.due, now + correct.fsrs.interval * DAY);
  assert.ok(SRS.masteryScore(correct) > SRS.masteryScore(wrongSnapshot));
});

test('SRS：加权抽题不重复，错词优先进入队列', () => {
  const now = Date.now();
  const state = SRS.createState(now);
  const items = DATA.core.slice(0, 40).map((entry) => ({ id: entry.w.toLowerCase() }));
  for (const item of items.slice(0, 8)) SRS.review(state, item.id, false, { now: now - DAY, type: 'meaning' });
  const picked = SRS.selectWords(items, state, now, 15, Q.mulberry32(7));
  assert.equal(picked.length, 15);
  assert.equal(new Set(picked.map((item) => item.id)).size, 15);
  assert.ok(picked.some((item) => items.slice(0, 8).some((wrong) => wrong.id === item.id)));
});

test('SRS：掌握度统计覆盖已见、已掌握、到期、薄弱', () => {
  const now = Date.now();
  const state = SRS.createState(now);
  SRS.review(state, 'a', true, { now: now - 10 * DAY, type: 'meaning' });
  SRS.review(state, 'b', false, { now, type: 'meaning' });
  const stats = SRS.masteryStats([{ id: 'a' }, { id: 'b' }, { id: 'c' }], state, now);
  assert.equal(stats.total, 3);
  assert.equal(stats.seen, 2);
  assert.equal(stats.due, 1);
  assert.equal(stats.weak, 1);
  assert.ok(stats.accuracy > 0 && stats.accuracy < 1);
});


test('快测：自评认识/模糊/不认识只做冷启动，不直接算已掌握', () => {
  const state = SRS.createState(0);
  const now = 1_000_000;
  SRS.seedFromSweep(state, 'known', 'known', now);
  const known = SRS.wordState(state, 'known');
  assert.equal(known.box, 2);
  assert.equal(known.due, now + 3 * DAY);
  assert.equal(known.selfRating, 'known');
  assert.equal(SRS.isMastered(known), false);

  SRS.seedFromSweep(state, 'fuzzy', 'fuzzy', now);
  const fuzzy = SRS.wordState(state, 'fuzzy');
  assert.equal(fuzzy.box, 1);
  assert.equal(fuzzy.due, now + DAY);

  SRS.seedFromSweep(state, 'unknown', 'unknown', now);
  const unknown = SRS.wordState(state, 'unknown');
  assert.equal(unknown.box, 0);
  assert.equal(unknown.due, now);
  assert.equal(unknown.wrong, 1);
});

test('快测：分层抽样估算词汇量并给 95% 区间', () => {
  const all = [];
  const sample = [];
  const answers = {};
  for (let band = 1; band <= 5; band += 1) {
    for (let i = 0; i < 10; i += 1) {
      const item = { id: `b${band}-${i}`, band };
      all.push(item);
      if (i < 5) sample.push(item);
    }
  }
  for (const item of sample) {
    const band = item.band;
    answers[item.id] = band === 1 ? 'known' : band === 2 ? 'unknown' : 'fuzzy';
  }
  const estimate = SRS.estimateVocabulary(sample, answers, all);
  assert.equal(estimate.sampleSize, 25);
  assert.equal(estimate.known, 5);
  assert.equal(estimate.unknown, 5);
  assert.equal(estimate.fuzzy, 15);
  assert.ok(estimate.estimate > 0);
  assert.ok(estimate.ci > 0);
  assert.equal(estimate.byBand.length, 5);
  assert.equal(estimate.byBand[0].rate, 1);
});

test('快测：全量过词是普查，置信区间为 0', () => {
  const all = Array.from({ length: 20 }, (_, i) => ({ id: `w${i}`, band: (i % 5) + 1 }));
  const answers = Object.fromEntries(all.map((item) => [item.id, 'known']));
  const estimate = SRS.estimateVocabulary(all, answers, all);
  assert.equal(estimate.census, true);
  assert.equal(estimate.ci, 0);
  assert.equal(estimate.estimate, 20);
});


test('诊断：选错另一个词的选项会记录易混对，并能生成辨析题', () => {
  const now = 1_000_000;
  const state = SRS.createState(now);
  SRS.review(state, 'affect', false, { now, type: 'meaning', chosenId: 'effect' });
  SRS.review(state, 'affect', false, { now, type: 'meaning', chosenId: 'effect' });
  const items = [
    { id: 'affect', word: 'affect', meaning: '影响', band: 2, pos: 'v.' },
    { id: 'effect', word: 'effect', meaning: '效果', band: 2, pos: 'n.' }
  ];
  const result = SRS.diagnose(items, state, now);
  assert.equal(result.confusions.length, 1);
  assert.equal(result.confusions[0].count, 2);
  assert.equal(result.confusions[0].a.id, 'affect');
  assert.equal(result.confusions[0].b.id, 'effect');
  assert.ok(result.suggestions.some((suggestion) => suggestion.kind === 'confusion'));
  const question = Q.makeConfusionQuestion(items, Q.mulberry32(9));
  assert.equal(question.type, 'confusion');
  assert.equal(question.options.length, 2);
  assert.equal(question.options.filter((option) => option.correct).length, 1);
  assert.ok(question.options.every((option) => option.itemId));
});

test('诊断：拼写 / 听辨 / 部分认识会分到不同弱项', () => {
  const now = 1_000_000;
  const state = SRS.createState(now);
  SRS.review(state, 'spell', false, { now, type: 'spelling' });
  SRS.review(state, 'listen', false, { now, type: 'meaning' });
  SRS.review(state, 'partial', false, { now, type: 'meaning', selfRating: 'fuzzy' });
  const items = [
    { id: 'spell', word: 'spell', meaning: '拼写', band: 2, pos: 'v.' },
    { id: 'listen', word: 'listen', meaning: '听', band: 2, pos: 'v.' },
    { id: 'partial', word: 'partial', meaning: '部分的；偏袒的', band: 2, pos: 'adj.' }
  ];
  const result = SRS.diagnose(items, state, now);
  assert.equal(result.errors.spelling, 1);
  assert.equal(result.errors.listening, 2);
  assert.equal(result.errors.partial, 1);
  assert.ok(result.spelling.some((entry) => entry.item.id === 'spell'));
  assert.ok(result.listening.some((entry) => entry.item.id === 'listen'));
  assert.ok(result.partial.some((entry) => entry.item.id === 'partial'));
});

test('题目：选义 / 选词各有 4 个唯一选项和 1 个正确答案', () => {
  const pool = DATA.core.slice(0, 60).map((entry) => ({
    id: entry.w.toLowerCase(),
    word: entry.w,
    phonetic: entry.p,
    meaning: entry.m,
    pos: entry.pos,
    band: entry.b,
    freqRank: entry.f
  }));
  const item = pool[0];
  for (const question of [Q.makeMeaningQuestion(item, pool, Q.mulberry32(1)), Q.makeWordQuestion(item, pool, Q.mulberry32(2))]) {
    assert.equal(question.options.length, 4);
    assert.equal(question.options.filter((option) => option.correct).length, 1);
    assert.equal(new Set(question.options.map((option) => option.text)).size, 4);
  }
});

test('题目：拼写比较忽略大小写与首尾空格，但不接受错词', () => {
  assert.equal(Q.spellingMatches('  Assignment ', 'assignment'), true);
  assert.equal(Q.spellingMatches('assignmnet', 'assignment'), false);
  assert.equal(Q.spellingMatches('', 'assignment'), false);
});

test('题目：句子排序带原句词块与译文，同义替换有 4 个选项', () => {
  const seed = wordsDoc.words.find((word) => word.seed);
  const order = Q.makeOrderQuestion(seed, Q.mulberry32(3));
  assert.ok(order);
  assert.deepEqual(order.answer, Q.tokenizeSentence(seed.examples[0].en));
  assert.equal(order.chips.length, order.answer.length);
  assert.ok(order.translation);

  const seedPool = wordsDoc.words.filter((word) => word.seed);
  const synonym = Q.makeSynonymQuestion(seed, seedPool, Q.mulberry32(4));
  assert.ok(synonym);
  assert.equal(synonym.options.length, 4);
  assert.equal(synonym.options.filter((option) => option.correct).length, 1);
});

test('题目：连线题 4 组，答案与释义各自打乱', () => {
  const items = wordsDoc.words.filter((word) => word.seed).slice(0, 4);
  const question = Q.makeMatchQuestion(items, Q.mulberry32(5));
  assert.equal(question.pairs.length, 4);
  assert.equal(question.meanings.length, 4);
  assert.equal(new Set(question.pairs.map((pair) => pair.id)).size, 4);
  assert.deepEqual(new Set(question.pairs.map((pair) => pair.id)), new Set(question.meanings.map((pair) => pair.id)));
});

test('词族：16 组词族，词形题有 1 个正确答案', () => {
  assert.equal(wordsDoc.families.length, 16);
  assert.ok(wordsDoc.families.every((family) => family.members.length >= 2));
  for (const family of wordsDoc.families) {
    const question = Q.makeFamilyQuestion(family, Q.mulberry32(11));
    assert.ok(question, family.id);
    assert.equal(question.type, 'family');
    assert.equal(question.options.filter((option) => option.correct).length, 1);
    const target = family.members.find((member) => member.word === question.itemWord);
    assert.ok(target && target.core, `${family.id} target should be core`);
  }
});

test('歌词填空：有单行歌词，选项 1 个正确', () => {
  const playlist = wordsDoc.playlists.find((entry) => entry.platform === 'netease');
  let candidate = null;
  for (const song of playlist.songs) {
    for (const [word, line] of Object.entries(song.snippets || {})) {
      const item = wordsDoc.words.find((entry) => entry.id === word);
      if (item) { candidate = { song, line, item }; break; }
    }
    if (candidate) break;
  }
  assert.ok(candidate);
  const question = Q.makeSongQuestion(candidate, wordsDoc.words, Q.mulberry32(3));
  assert.ok(question);
  assert.equal(question.type, 'song');
  assert.ok(question.prompt.includes('____'));
  assert.equal(question.options.filter((option) => option.correct).length, 1);
});

test('相近词配对：5 组，左右一一对应', () => {
  const board = Q.makeContrastMatchBoard(wordsDoc.contrast.groups, Q.mulberry32(13), 5);
  assert.ok(board);
  assert.equal(board.pairs.length, 5);
  assert.equal(board.words.length, 5);
  assert.equal(board.definitions.length, 5);
  assert.deepEqual(new Set(board.words.map((pair) => pair.id)), new Set(board.pairs.map((pair) => pair.id)));
  assert.deepEqual(new Set(board.definitions.map((pair) => pair.id)), new Set(board.pairs.map((pair) => pair.id)));
});

test('词形变化：2168 个词有 ECDICT 变形，16 组有变形例句', () => {
  assert.equal(wordsDoc.words.filter((word) => Array.isArray(word.forms) && word.forms.length).length, 2168);
  assert.equal(wordsDoc.families.filter((family) => family.formExample).length, 16);
  const sample = wordsDoc.words.find((word) => word.id === 'assignment');
  assert.equal(sample.forms[0].w, 'assignments');
});

test('例句/词形/歌词语境里的非核心词都有基础词翻译', () => {
  const core = new Set(wordsDoc.words.map((word) => word.id));
  const common = new Set((wordsDoc.common.words || []).map((word) => word.w.toLowerCase()));
  const missing = new Set();
  const add = (text) => {
    for (const token of String(text || '').toLowerCase().match(/[a-z][a-z'-]*/g) || []) {
      const clean = token.replace(/^['-]+|['-]+$/g, '');
      if (clean.length > 1 && !core.has(clean) && !common.has(clean)) missing.add(clean);
    }
  };
  for (const word of wordsDoc.words) {
    for (const example of word.examples || []) add(example.en);
    for (const collocation of word.collocations || []) add(collocation);
  }
  for (const family of wordsDoc.families) add(family.formExample && family.formExample.sentence);
  for (const playlist of wordsDoc.playlists) {
    for (const song of playlist.songs || []) {
      add(song.title); add(song.artist);
      for (const line of Object.values(song.snippets || {})) add(line);
    }
  }
  assert.equal(missing.size, 0, `missing: ${[...missing].slice(0, 15).join(', ')}`);
});

test('词形填空：16 组例句，正确答案在选项里', () => {
  const families = wordsDoc.families.filter((family) => family.formExample);
  assert.equal(families.length, 16);
  for (const family of families) {
    const question = Q.makeWordFormQuestion(family, Q.mulberry32(1));
    assert.ok(question, family.id);
    assert.equal(question.type, 'form');
    assert.equal(question.options.filter((option) => option.correct).length, 1);
    assert.equal(question.options.find((option) => option.correct).text, family.formExample.answer);
    assert.ok(question.prompt.includes('____'));
  }
});

test('双连线：单词、读音、中文三列各 5 个且一一对应', () => {
  const board = Q.makeDoubleMatchBoard(wordsDoc.words.slice(0, 40), Q.mulberry32(6));
  assert.equal(board.pairs.length, 5);
  assert.equal(board.words.length, 5);
  assert.equal(board.sounds.length, 5);
  assert.equal(board.meanings.length, 5);
  assert.deepEqual(new Set(board.words.map((pair) => pair.id)), new Set(board.pairs.map((pair) => pair.id)));
  assert.deepEqual(new Set(board.sounds.map((pair) => pair.id)), new Set(board.pairs.map((pair) => pair.id)));
  assert.deepEqual(new Set(board.meanings.map((pair) => pair.id)), new Set(board.pairs.map((pair) => pair.id)));
});

test('连连看：6 组，左右配对唯一，三种模式', () => {
  for (const mode of ['en-zh', 'audio-en', 'audio-zh']) {
    const board = Q.makeMatchBoard(wordsDoc.words.slice(0, 40), mode, Q.mulberry32(5));
    assert.equal(board.pairs.length, 6);
    assert.equal(new Set(board.left.map((card) => card.pairId)).size, 6);
    assert.equal(new Set(board.right.map((card) => card.pairId)).size, 6);
    assert.deepEqual(new Set(board.left.map((card) => card.pairId)), new Set(board.right.map((card) => card.pairId)));
    if (mode.startsWith('audio')) assert.ok(board.left.every((card) => card.kind === 'audio'));
    assert.ok(board.right.every((card) => card.kind === (mode === 'audio-en' ? 'word' : 'meaning')));
  }
});

test('歌单索引：QQ/网易云各 10 首，命中词都在核心词内', () => {
  assert.equal(wordsDoc.playlists.length, 2);
  const ids = new Set(wordsDoc.words.map((word) => word.id));
  for (const playlist of wordsDoc.playlists) {
    assert.ok(playlist.songs.length >= 10, playlist.id);
  if (playlist.id === 'qq-9814799541') assert.ok(playlist.songs.length >= 1000, 'QQ 全量歌单');
    for (const song of playlist.songs) {
      assert.ok(Array.isArray(song.words));
      for (const word of song.words) assert.ok(ids.has(word), `${playlist.id} ${song.title} ${word}`);
    }
  }
});

test('流行文化联想：33 个词，全部在 2607 核心词内', () => {
  assert.equal(Object.keys(wordsDoc.culture).length, 33);
  const ids = new Set(wordsDoc.words.map((word) => word.id));
  for (const key of Object.keys(wordsDoc.culture)) assert.ok(ids.has(key), key);
});

test('近义辨析：632 组，题目的正确答案属于核心词', () => {
  assert.equal(wordsDoc.contrast.groups.length, 632);
  const group = wordsDoc.contrast.groups.find((entry) => entry.coreCount >= 3 && entry.words.some((word) => word.example));
  assert.ok(group);
  const question = Q.makeContrastQuestion(group, Q.mulberry32(12));
  assert.ok(question);
  assert.equal(question.type, 'contrast');
  assert.equal(question.options.filter((option) => option.correct).length, 1);
  const target = group.words.find((word) => word.word === question.itemWord);
  assert.ok(target && target.core, 'target should be a core word');
});

test('听写/选词填空：有例句才能出题，答案正确', () => {
  const seed = wordsDoc.words.find((word) => word.seed && word.examples && word.examples[0]);
  const dictation = Q.makeDictationQuestion(seed, Q.mulberry32(8));
  assert.ok(dictation);
  assert.equal(dictation.type, 'dictation');
  assert.equal(Q.spellingMatches(seed.examples[0].en, dictation.answer), true);
  const cloze = Q.makeClozeQuestion(seed, wordsDoc.words, Q.mulberry32(9));
  assert.ok(cloze);
  assert.equal(cloze.type, 'cloze');
  assert.ok(cloze.prompt.includes('____'));
  assert.equal(cloze.options.filter((option) => option.correct).length, 1);
});

test('例句里每个英文词都能在核心词或基础词库里查到', () => {
  const core = new Set(wordsDoc.words.map((word) => word.id));
  const common = new Set((wordsDoc.common.words || []).map((word) => word.w.toLowerCase()));
  assert.ok(common.size > 2000);
  const missing = new Set();
  for (const word of wordsDoc.words) {
    for (const example of word.examples || []) {
      for (const token of (example.en || '').toLowerCase().match(/[a-z][a-z'-]*/g) || []) {
        const clean = token.replace(/^['-]+|['-]+$/g, '');
        if (!core.has(clean) && !common.has(clean)) missing.add(clean);
      }
    }
  }
  assert.equal(missing.size, 0, `missing: ${[...missing].slice(0, 10).join(', ')}`);
});

test('题集覆盖 7 种题型所需的数据', () => {
  const all = DATA.packs.flatMap((pack) => pack.words);
  assert.ok(all.some((word) => word.examples && word.examples[0]));
  assert.ok(all.some((word) => word.synonyms && word.synonyms.length));
  assert.ok(all.filter((word) => word.visual && word.visual.kind !== 'abstract').length >= 20);
});
