// 听力词汇系统 · 加权抽题与掌握度模型
// 无依赖，可被浏览器 <script> 直接加载，也可在 Node 测试中读取 globalThis.ListeningSRS。
(function (root) {
  'use strict';

  const VERSION = 1;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const WRONG_RETRY_MS = 5 * 60 * 1000;
  const BOX_DAYS = [1, 3, 7, 14, 30, 60];
  const MAX_BOX = BOX_DAYS.length - 1;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function dayKey(ms) {
    const date = new Date(ms);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function createWordState() {
    return {
      box: 0,
      due: 0,
      seen: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      lastSeen: null,
      lastResult: null,
      selfRating: null
    };
  }

  function createState(now = Date.now()) {
    return {
      version: VERSION,
      createdAt: now,
      day: 1,
      sweep: null,
      diagnosis: { confusions: {}, errors: { confusion: 0, partial: 0, spelling: 0, listening: 0 } },
      words: {},
      history: {
        total: 0,
        correct: 0,
        byType: {},
        daily: {}
      },
      settings: {
        voice: '',
        rate: 0.9,
        volume: 1,
        sfx: true,
        motion: true,
        onlineTts: true,
        systemTtsFallback: false,
        offlineVoice: false,
        translateAfterAnswer: true,
        newPerDay: 20
      }
    };
  }

  function wordState(state, id) {
    return state.words[id] || createWordState();
  }

  function masteryScore(stateOrWord) {
    const ws = stateOrWord || {};
    if (!ws.seen) return 0;
    const box = clamp(ws.box, 0, MAX_BOX) / MAX_BOX;
    const accuracy = (ws.correct + 1) / (ws.correct + ws.wrong + 2);
    const streak = clamp(ws.streak, 0, 5) / 5;
    return clamp(0.55 * box + 0.3 * accuracy + 0.15 * streak, 0, 1);
  }

  function isMastered(ws) {
    if (!ws || ws.seen < 3 || ws.box < 4) return false;
    return ws.correct / Math.max(1, ws.correct + ws.wrong) >= 0.75;
  }

  function isDue(ws, now) {
    return Boolean(ws && ws.seen && ws.due && ws.due <= now);
  }

  function weightFor(ws, now) {
    if (!ws || !ws.seen) return 1;
    const mastery = masteryScore(ws);
    if (isDue(ws, now)) {
      const overdueDays = Math.min(30, (now - ws.due) / DAY_MS);
      return 0.8 + overdueDays * 0.12 + (ws.wrong || 0) * 0.25 + (1 - mastery) * 0.8;
    }
    return Math.max(0.05, (1 - mastery) * 0.35);
  }

  function pickWeighted(items, state, now, rng = Math.random) {
    if (!items.length) return null;
    const weights = items.map((item) => {
      const priority = typeof item.examPriority === 'number' ? Math.max(0.1, item.examPriority) : 1;
      const boost = typeof item.sampleBoost === 'number' ? Math.max(0.1, item.sampleBoost) : 1;
      return weightFor(wordState(state, item.id), now) * priority * boost;
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let roll = rng() * total;
    for (let i = 0; i < items.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function selectWords(items, state, now, count, rng = Math.random) {
    const picked = [];
    const used = new Set();
    const unmastered = items.filter((item) => !isMastered(wordState(state, item.id)));
    const due = unmastered.filter((item) => isDue(wordState(state, item.id), now));
    const fresh = unmastered.filter((item) => !wordState(state, item.id).seen);
    const wrong = unmastered.filter((item) => (wordState(state, item.id).wrong || 0) > 0 && !isMastered(wordState(state, item.id)));

    const pools = [
      { pool: wrong, quota: Math.ceil(count * 0.3) },
      { pool: due, quota: Math.ceil(count * 0.25) },
      { pool: fresh, quota: Math.ceil(count * 0.25) },
      { pool: unmastered, quota: count }
    ];

    for (const { pool, quota } of pools) {
      let added = 0;
      const candidates = pool.filter((item) => !used.has(item.id));
      while (added < quota && candidates.length) {
        const item = pickWeighted(candidates, state, now, rng);
        if (!item) break;
        picked.push(item);
        used.add(item.id);
        candidates.splice(candidates.indexOf(item), 1);
        added += 1;
        if (picked.length >= count) break;
      }
      if (picked.length >= count) break;
    }

    if (picked.length < count) {
      const rest = items.filter((item) => !used.has(item.id));
      while (picked.length < count && rest.length) {
        const item = pickWeighted(rest, state, now, rng);
        if (!item) break;
        picked.push(item);
        used.add(item.id);
        rest.splice(rest.indexOf(item), 1);
      }
    }
    return picked.slice(0, count);
  }

  const FSRS_W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61];

  function fsrsUpdate(ws, correct, selfRating, now) {
    const grade = !correct ? 1 : selfRating === 'fuzzy' ? 2 : selfRating === 'known' ? 4 : 3;
    const prior = ws.fsrs || { stability: 0, difficulty: 0, last: now, reps: 0 };
    let stability = prior.stability || 0;
    let difficulty = prior.difficulty || 0;
    const elapsed = Math.max(0, (now - (prior.last || now)) / DAY_MS);
    if (!stability) {
      stability = Math.max(FSRS_W[grade - 1], 0.1);
      difficulty = Math.min(Math.max(FSRS_W[4] - FSRS_W[5] * (grade - 3), 1), 10);
    } else {
      const retrievability = Math.pow(1 + elapsed / (9 * stability), -1);
      const nextDifficulty = Math.min(Math.max(FSRS_W[7] * FSRS_W[4] + (1 - FSRS_W[7]) * (difficulty - FSRS_W[6] * (grade - 3)), 1), 10);
      let nextStability;
      if (grade === 1) {
        nextStability = FSRS_W[11] * Math.pow(difficulty, -FSRS_W[12]) * (Math.pow(stability + 1, FSRS_W[13]) - 1) * Math.exp((1 - retrievability) * FSRS_W[14]);
      } else {
        nextStability = stability * (1 + Math.exp(FSRS_W[8]) * (11 - difficulty) * Math.pow(stability, -FSRS_W[9]) * (Math.exp((1 - retrievability) * FSRS_W[10]) - 1) * (grade === 2 ? FSRS_W[15] : 1) * (grade === 4 ? FSRS_W[16] : 1));
      }
      stability = Math.max(0.1, nextStability);
      difficulty = nextDifficulty;
    }
    const interval = Math.min(36500, Math.max(1, Math.round(stability * 9 * (1 / 0.9 - 1))));
    ws.fsrs = { stability, difficulty, last: now, reps: (prior.reps || 0) + 1, interval };
    return ws.fsrs;
  }

  function review(state, id, correct, options = {}) {
    const now = options.now || Date.now();
    const type = options.type || 'mixed';
    const ws = state.words[id] || createWordState();
    ws.seen += 1;
    ws.lastSeen = now;
    ws.lastResult = Boolean(correct);
    if (!Array.isArray(ws.mistakes)) ws.mistakes = [];
    if (!state.diagnosis) state.diagnosis = { confusions: {}, errors: { confusion: 0, partial: 0, spelling: 0, listening: 0 } };
    if (!state.diagnosis.confusions) state.diagnosis.confusions = {};
    if (!state.diagnosis.errors) state.diagnosis.errors = { confusion: 0, partial: 0, spelling: 0, listening: 0 };

    if (correct) {
      ws.correct += 1;
      ws.streak += 1;
      ws.box = Math.min(MAX_BOX, ws.box + 1);
      ws.due = now + BOX_DAYS[ws.box] * DAY_MS;
    } else {
      ws.wrong += 1;
      ws.streak = 0;
      ws.box = Math.max(0, ws.box - 1);
      ws.due = now + WRONG_RETRY_MS;
      const chosenId = options.chosenId && options.chosenId !== id ? options.chosenId : null;
      ws.mistakes.push({ type, chosen: chosenId, at: now });
      if (ws.mistakes.length > 30) ws.mistakes.shift();
      if (type === 'spelling') state.diagnosis.errors.spelling += 1;
      else state.diagnosis.errors.listening += 1;
      if (options.selfRating === 'fuzzy' || options.partial) state.diagnosis.errors.partial += 1;
      if (chosenId) {
        const pair = [id, chosenId].sort().join('|');
        const entry = state.diagnosis.confusions[pair] || { count: 0, lastAt: now };
        entry.count += 1;
        entry.lastAt = now;
        state.diagnosis.confusions[pair] = entry;
        state.diagnosis.errors.confusion += 1;
      }
    }

    const fsrs = fsrsUpdate(ws, Boolean(correct), options.selfRating, now);
    if (correct) ws.due = now + fsrs.interval * DAY_MS;
    if (options.selfRating) ws.selfRating = options.selfRating;
    state.words[id] = ws;
    state.history.total += 1;
    if (correct) state.history.correct += 1;

    const byType = state.history.byType[type] || { total: 0, correct: 0 };
    byType.total += 1;
    if (correct) byType.correct += 1;
    state.history.byType[type] = byType;

    const key = dayKey(now);
    const daily = state.history.daily[key] || { total: 0, correct: 0 };
    daily.total += 1;
    if (correct) daily.correct += 1;
    state.history.daily[key] = daily;
    return ws;
  }


  function seedFromSweep(state, id, rating, now = Date.now()) {
    const ws = state.words[id] || createWordState();
    ws.seen = Math.max(ws.seen, 1);
    ws.lastSeen = now;
    ws.selfRating = rating;
    if (rating === 'known') {
      ws.correct = Math.max(ws.correct, 1);
      ws.box = Math.max(ws.box, 2);
      ws.streak = Math.max(ws.streak, 1);
      ws.due = Math.max(ws.due || 0, now + 3 * DAY_MS);
    } else if (rating === 'fuzzy') {
      ws.box = Math.max(ws.box, 1);
      ws.due = Math.max(ws.due || 0, now + DAY_MS);
    } else {
      ws.box = 0;
      ws.wrong = Math.max(ws.wrong, 1);
      ws.due = now;
    }
    state.words[id] = ws;
    return ws;
  }

  // 分层抽样估计：按词频带估算「认识 + 0.5 × 模糊」的词汇量。
  // 传入的是参与快测的样本词和全部词（都需要 id / band）。
  function estimateVocabulary(sampleItems, answers, allItems) {
    const bands = [1, 2, 3, 4, 5];
    const population = new Map(bands.map((band) => [band, 0]));
    for (const item of allItems) population.set(item.band, (population.get(item.band) || 0) + 1);
    const stats = new Map(bands.map((band) => [band, { band, population: population.get(band) || 0, sample: 0, known: 0, fuzzy: 0, unknown: 0 }]));
    for (const item of sampleItems) {
      const entry = stats.get(item.band);
      if (!entry) continue;
      const rating = answers[item.id];
      if (rating === 'known') { entry.sample += 1; entry.known += 1; }
      else if (rating === 'fuzzy') { entry.sample += 1; entry.fuzzy += 1; }
      else if (rating === 'unknown') { entry.sample += 1; entry.unknown += 1; }
    }
    const byBand = [];
    let estimate = 0;
    let variance = 0;
    let known = 0;
    let fuzzy = 0;
    let unknown = 0;
    let sampleSize = 0;
    for (const band of bands) {
      const entry = stats.get(band);
      const rate = entry.sample ? (entry.known + 0.5 * entry.fuzzy) / entry.sample : 0;
      const estimatedKnown = rate * entry.population;
      estimate += estimatedKnown;
      if (entry.sample > 0) variance += entry.population ** 2 * rate * (1 - rate) / entry.sample;
      known += entry.known;
      fuzzy += entry.fuzzy;
      unknown += entry.unknown;
      sampleSize += entry.sample;
      byBand.push({ ...entry, rate, estimatedKnown });
    }
    const census = sampleSize === allItems.length;
    const ci = census ? 0 : 1.96 * Math.sqrt(variance);
    return {
      estimate: Math.round(estimate),
      ci: Math.round(ci),
      sampleSize,
      known,
      fuzzy,
      unknown,
      census,
      byBand
    };
  }

  function diagnose(items, state, now = Date.now()) {
    const byId = new Map(items.map((item) => [item.id, item]));
    if (!state.diagnosis) state.diagnosis = { confusions: {}, errors: { confusion: 0, partial: 0, spelling: 0, listening: 0 } };
    const confusions = Object.entries(state.diagnosis.confusions || {})
      .map(([pair, value]) => {
        const [a, b] = pair.split('|');
        return { a: byId.get(a), b: byId.get(b), count: value.count, lastAt: value.lastAt };
      })
      .filter((entry) => entry.a && entry.b)
      .sort((x, y) => y.count - x.count);

    const partial = [];
    const spelling = [];
    const listening = [];
    for (const item of items) {
      const ws = wordState(state, item.id);
      if (!ws.seen) continue;
      const mistakes = Array.isArray(ws.mistakes) ? ws.mistakes : [];
      const hasSpelling = mistakes.some((mistake) => mistake.type === 'spelling');
      const hasListening = mistakes.some((mistake) => ['meaning', 'word', 'order', 'synonym', 'match', 'confusion'].includes(mistake.type));
      const senses = String(item.meaning || '').split(/[；;]/).filter(Boolean);
      if (ws.selfRating === 'fuzzy' || (senses.length > 1 && ws.wrong > 0)) partial.push({ item, score: masteryScore(ws), senses });
      if (hasSpelling) spelling.push({ item, score: masteryScore(ws), count: mistakes.filter((mistake) => mistake.type === 'spelling').length });
      if (hasListening) listening.push({ item, score: masteryScore(ws), count: mistakes.filter((mistake) => ['meaning', 'word', 'order', 'synonym', 'match', 'confusion'].includes(mistake.type)).length });
    }
    const byScore = (x, y) => x.score - y.score;
    partial.sort(byScore);
    spelling.sort((x, y) => y.count - x.count || x.score - y.score);
    listening.sort((x, y) => y.count - x.count || x.score - y.score);

    const suggestions = [];
    for (const conf of confusions.slice(0, 3)) suggestions.push({ kind: 'confusion', ids: [conf.a.id, conf.b.id], label: `${conf.a.word} ↔ ${conf.b.word}`, count: conf.count });
    for (const entry of partial.slice(0, 3)) suggestions.push({ kind: 'partial', ids: [entry.item.id], label: entry.item.word, count: entry.senses.length });
    for (const entry of spelling.slice(0, 3)) suggestions.push({ kind: 'spelling', ids: [entry.item.id], label: entry.item.word, count: entry.count });
    for (const entry of listening.slice(0, 3)) suggestions.push({ kind: 'listening', ids: [entry.item.id], label: entry.item.word, count: entry.count });

    return {
      confusions: confusions.slice(0, 8).map((entry) => ({ a: entry.a, b: entry.b, count: entry.count, lastAt: entry.lastAt })),
      partial: partial.slice(0, 8),
      spelling: spelling.slice(0, 8),
      listening: listening.slice(0, 8),
      errors: state.diagnosis.errors,
      suggestions
    };
  }

  function masteryStats(items, state, now = Date.now()) {
    let scoreSum = 0;
    let seen = 0;
    let mastered = 0;
    let weak = 0;
    let due = 0;
    for (const item of items) {
      const ws = wordState(state, item.id);
      if (ws.seen) {
        seen += 1;
        scoreSum += masteryScore(ws);
        if (isMastered(ws)) mastered += 1;
        if ((ws.wrong || 0) > 0 && masteryScore(ws) < 0.45) weak += 1;
        if (isDue(ws, now)) due += 1;
      }
    }
    return {
      total: items.length,
      seen,
      mastered,
      weak,
      due,
      mastery: scoreSum / Math.max(1, items.length),
      seenRate: seen / Math.max(1, items.length),
      masteredRate: mastered / Math.max(1, items.length),
      accuracy: state.history.total ? state.history.correct / state.history.total : 0
    };
  }

  root.ListeningSRS = {
    VERSION,
    DAY_MS,
    WRONG_RETRY_MS,
    BOX_DAYS,
    MAX_BOX,
    dayKey,
    createWordState,
    createState,
    wordState,
    masteryScore,
    seedFromSweep,
    fsrsUpdate,
    estimateVocabulary,
    diagnose,
    isMastered,
    isDue,
    weightFor,
    pickWeighted,
    selectWords,
    review,
    masteryStats
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
