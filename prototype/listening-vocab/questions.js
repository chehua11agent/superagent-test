// 听力词汇系统 · 题目生成
// 无依赖；浏览器与 Node 测试共用。
(function (root) {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function random() {
      a += 0x6d2b79f5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(items, rng = Math.random) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function normalizeAnswer(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^a-z0-9' -]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function spellingMatches(value, answer) {
    return normalizeAnswer(value) === normalizeAnswer(answer);
  }

  function uniqueOptions(correct, candidates, pickText, count, rng, pickId, pickPos) {
    const options = [{ text: correct, correct: true }];
    const seen = new Set([correct]);
    for (const candidate of shuffle(candidates, rng)) {
      const text = pickText(candidate);
      if (!text || seen.has(text)) continue;
      options.push({ text, correct: false, itemId: pickId ? pickId(candidate) : undefined, pos: pickPos ? pickPos(candidate) : '' });
      seen.add(text);
      if (options.length >= count) break;
    }
    return shuffle(options, rng);
  }

  function sameBandPool(item, pool) {
    const samePos = pool.filter((candidate) => candidate.id !== item.id && candidate.pos && candidate.pos === item.pos);
    const sameBand = samePos.filter((candidate) => Math.abs((candidate.band || 3) - (item.band || 3)) <= 1);
    return sameBand.length >= 6 ? sameBand : samePos.length >= 6 ? samePos : pool.filter((candidate) => candidate.id !== item.id);
  }

  function makeMeaningQuestion(item, pool, rng) {
    const candidates = sameBandPool(item, pool).filter((candidate) => candidate.meaning && candidate.meaning !== item.meaning);
    return {
      type: 'meaning',
      title: '听音选义',
      prompt: '听发音，选出最贴近的中文意思',
      item,
      audio: item.word,
      options: uniqueOptions(item.meaning, candidates, (candidate) => candidate.meaning, 4, rng, (candidate) => candidate.id, (candidate) => candidate.pos).map((option) => option.correct ? { ...option, itemId: item.id, pos: item.pos } : option),
      explanation: `${item.word} ${item.phonetic || ''} — ${item.meaning}`
    };
  }

  function makeWordQuestion(item, pool, rng) {
    const candidates = sameBandPool(item, pool).filter((candidate) => candidate.word && candidate.word !== item.word);
    return {
      type: 'word',
      title: '听音选词',
      prompt: '听发音，选出你听到的单词',
      item,
      audio: item.word,
      options: uniqueOptions(item.word, candidates, (candidate) => candidate.word, 4, rng, (candidate) => candidate.id, (candidate) => candidate.pos).map((option) => option.correct ? { ...option, itemId: item.id, pos: item.pos } : option),
      explanation: `${item.word} ${item.phonetic || ''} — ${item.meaning}`
    };
  }

  function makeSpellingQuestion(item) {
    return {
      type: 'spelling',
      title: '听音拼写',
      prompt: '听发音，把单词完整拼出来（输入框，无字母块）',
      item,
      audio: item.word,
      answer: item.word,
      hint: item.meaning,
      explanation: `${item.word} ${item.phonetic || ''} — ${item.meaning}`
    };
  }

  function tokenizeSentence(sentence) {
    return String(sentence || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function makeOrderQuestion(item, rng) {
    const example = item.examples && item.examples[0];
    if (!example) return null;
    const answer = tokenizeSentence(example.en);
    if (answer.length < 4 || answer.length > 16) return null;
    let chips = shuffle(answer, rng);
    let guard = 0;
    while (chips.join(' ') === answer.join(' ') && guard < 10) {
      chips = shuffle(answer, rng);
      guard += 1;
    }
    return {
      type: 'order',
      title: '句子排序',
      prompt: '听句子，把打乱的词块排成正确顺序',
      item,
      audio: example.en,
      answer,
      chips,
      translation: example.zh,
      explanation: `${example.en} — ${example.zh}`
    };
  }

  function makeSynonymQuestion(item, pool, rng) {
    if (!item.synonyms || !item.synonyms.length) return null;
    const example = (item.examples && item.examples[0]) || null;
    const correct = item.synonyms[0];
    const candidates = [];
    for (const candidate of pool) {
      if (candidate.id === item.id) continue;
      for (const synonym of candidate.synonyms || []) {
        if (synonym.toLowerCase() !== correct.toLowerCase() && synonym.toLowerCase() !== item.word.toLowerCase()) {
          candidates.push({ text: synonym });
        }
      }
    }
    const options = uniqueOptions(correct, candidates, (candidate) => candidate.text, 4, rng);
    if (options.length < 3) return null;
    return {
      type: 'synonym',
      title: '同义替换',
      prompt: example ? '听句子，选出与句中划线词意思最接近的选项' : '听发音，选出最接近的同义词',
      item,
      audio: example ? example.en : item.word,
      sentence: example ? example.en : '',
      sentenceZh: example ? example.zh : '',
      target: item.word,
      options,
      explanation: `${item.word} ≈ ${correct}${item.synonymGroup ? `；${item.synonymGroup}` : ''}`
    };
  }

  function makeConfusionQuestion(items, rng) {
    if (!items || items.length < 2) return null;
    const target = items[Math.floor(rng() * items.length)];
    const options = items.map((item) => ({ text: item.word, correct: item.id === target.id, itemId: item.id }));
    return {
      type: 'confusion',
      title: '易混词辨析',
      prompt: '听发音，选出你听到的词；这几个词你之前混过',
      item: target,
      audio: target.word,
      options: shuffle(options, rng),
      explanation: items.map((item) => `${item.word} — ${item.meaning}`).join('；')
    };
  }

  function makeDictationQuestion(item, rng) {
    const example = item.examples && item.examples[0];
    if (!example || !example.en) return null;
    return {
      type: 'dictation',
      title: '听写句子',
      prompt: '听整句，输入你听到的完整句子',
      item,
      audio: example.en,
      answer: example.en,
      hint: example.zh || item.meaning,
      translation: example.zh || '',
      explanation: `${example.en} — ${example.zh || item.meaning}`
    };
  }

  function makeClozeQuestion(item, pool, rng) {
    const example = item.examples && item.examples[0];
    if (!example || !example.en) return null;
    const escaped = String(item.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sentence = String(example.en).replace(new RegExp(`\\b${escaped}\\b`, 'i'), '____');
    if (!sentence.includes('____')) return null;
    const candidates = sameBandPool(item, pool).filter((candidate) => candidate.meaning && candidate.meaning !== item.meaning);
    return {
      type: 'cloze',
      title: '选词填空',
      prompt: `选词填空：${sentence}`,
      item,
      sentence,
      translation: example.zh || '',
      options: uniqueOptions(item.word, candidates, (candidate) => candidate.word, 4, rng, (candidate) => candidate.id, (candidate) => candidate.pos).map((option) => option.correct ? { ...option, itemId: item.id, pos: item.pos } : option),
      explanation: `${example.en} — ${example.zh || item.meaning}`
    };
  }

  function makeSongQuestion(candidate, pool, rng) {
    if (!candidate || !candidate.item || !candidate.song || !candidate.line) return null;
    const word = candidate.item.word;
    const escaped = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const line = String(candidate.line).replace(new RegExp(escaped, 'i'), '____');
    const distractors = shuffle(pool.filter((item) => item.id !== candidate.item.id), rng).slice(0, 3);
    const options = shuffle([
      { text: word, correct: true, itemId: candidate.item.id },
      ...distractors.map((item) => ({ text: item.word, correct: false, itemId: item.id }))
    ], rng);
    return {
      type: 'song',
      title: '歌词填空',
      prompt: `歌词填空：${line}`,
      item: candidate.item,
      source: `${candidate.song.title} · ${candidate.song.artist}`,
      songUrl: candidate.song.url,
      options,
      explanation: `${candidate.song.title} — ${candidate.song.artist}；${word} ${candidate.item.pos || ''} ${candidate.item.meaning}`
    };
  }

  function makeContrastQuestion(group, rng) {
    if (!group || !Array.isArray(group.words) || group.words.length < 2) return null;
    const coreWords = group.words.filter((word) => word.core && word.meaning);
    if (!coreWords.length) return null;
    const withExample = group.words.filter((word) => word.core && word.example && word.example.en);
    let target;
    let prompt;
    if (withExample.length) {
      target = withExample[Math.floor(rng() * withExample.length)];
      const escaped = String(target.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const sentence = String(target.example.en).replace(new RegExp(escaped, 'i'), '____');
      prompt = `选词填空：${sentence}`;
    } else {
      const withDefinition = group.words.filter((word) => word.core && word.definition);
      target = withDefinition[Math.floor(rng() * withDefinition.length)];
      prompt = `这组近义表达里，表示「${target.definition}」的是？`;
    }
    if (!target) return null;
    const options = shuffle(group.words.map((word) => ({
      text: word.word,
      correct: word.word === target.word,
      itemId: word.word,
      pos: word.pos || ''
    })), rng);
    return {
      type: 'contrast',
      title: '近义辨析',
      prompt,
      itemWord: target.word,
      options,
      explanation: `${group.description || '近义辨析'} ${group.words.map((word) => `${word.word}：${word.definition || word.meaning || ''}`).join('；')}`
    };
  }

  function makeContrastMatchBoard(groups, rng, count = 5) {
    const candidates = [];
    for (const group of groups || []) {
      for (const word of group.words || []) {
        if (word.definition && word.word && !candidates.some((entry) => entry.word === word.word)) {
          candidates.push({ id: `${group.id}-${word.word}`, word: word.word, definition: word.definition, itemId: word.core ? word.word : null, group: group.description || '' });
        }
      }
    }
    const picked = shuffle(candidates, rng).slice(0, Math.min(count, candidates.length));
    if (picked.length < 2) return null;
    return {
      mode: 'contrast-match',
      pairs: picked,
      words: shuffle(picked, rng),
      definitions: shuffle(picked, rng)
    };
  }

  function editDistance(a, b) {
    const left = a.toLowerCase();
    const right = b.toLowerCase();
    const dp = Array.from({ length: left.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= right.length; j += 1) dp[0][j] = j;
    for (let i = 1; i <= left.length; i += 1) {
      for (let j = 1; j <= right.length; j += 1) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
      }
    }
    return dp[left.length][right.length];
  }

  function makeLookalikeMeanings(item, pool, rng, count = 4) {
    const target = item.word.toLowerCase();
    const scored = [];
    for (const other of pool) {
      if (!other || other.id === item.id || !other.meaning) continue;
      const word = other.word.toLowerCase();
      if (word === target) continue;
      const distance = editDistance(target, word);
      if (distance > 4) continue;
      if (Math.abs(word.length - target.length) > 3) continue;
      const firstBonus = word[0] === target[0] ? -0.6 : 0;
      const prefix = word.slice(0, 2) === target.slice(0, 2) ? -0.4 : 0;
      scored.push({ word: other.word, meaning: other.meaning, score: distance + Math.abs(word.length - target.length) * 0.5 + firstBonus + prefix });
    }
    scored.sort((a, b) => a.score - b.score);
    const chosen = [];
    for (const entry of scored) {
      if (chosen.some((item2) => item2.meaning === entry.meaning || item2.word === entry.word)) continue;
      chosen.push(entry);
      if (chosen.length >= count - 1) break;
    }
    if (chosen.length < count - 1) {
      for (const other of shuffle(pool.filter((entry) => entry.id !== item.id && entry.meaning), rng)) {
        if (chosen.length >= count - 1) break;
        if (chosen.some((entry) => entry.meaning === other.meaning || entry.word === other.word)) continue;
        chosen.push({ word: other.word, meaning: other.meaning, score: 99 });
      }
    }
    const options = shuffle([{ text: item.meaning, correct: true, word: item.word }, ...chosen.map((entry) => ({ text: entry.meaning, correct: false, word: entry.word }))], rng);
    return { options, lookalikes: chosen.map((entry) => entry.word) };
  }

  function makeLookalikeQuestion(item, pool, rng) {
    const { options, lookalikes } = makeLookalikeMeanings(item, pool, rng, 4);
    return {
      type: 'lookalike',
      title: '形近词选义',
      prompt: `选出 ${item.word} 的正确意思`,
      item,
      options,
      lookalikes,
      answer: item.meaning,
      audio: item.word,
      explanation: `${item.word} — ${item.meaning}；形近词：${lookalikes.join(' / ')}`
    };
  }

  function makeWordFormQuestion(family, rng) {
    const example = family && family.formExample;
    if (!example || !example.sentence) return null;
    const target = (family.members || []).find((member) => member.word === example.answer);
    if (!target) return null;
    const options = shuffle((family.members || []).map((member) => ({ text: member.word, correct: member.word === target.word, pos: member.pos || '' })), rng);
    return {
      type: 'form',
      title: '词形填空',
      prompt: `用括号里 ${family.base} 的正确形式填空：${example.sentence}`,
      itemWord: target.word,
      base: family.base,
      translation: example.zh || '',
      answer: target.word,
      options,
      explanation: `${example.sentence.replace('____', target.word)} — ${example.zh || ''}；${target.word} ${target.pos || ''} ${target.meaning || ''}`
    };
  }

  function makeDoubleMatchBoard(items, rng, count = 5) {
    if (!Array.isArray(items) || items.length < 2) return null;
    const picked = shuffle(items, rng).slice(0, Math.min(count, items.length));
    const pairs = picked.map((item, index) => ({
      id: `${item.id}-${index}`,
      item,
      word: item.word,
      phonetic: item.phonetic || '',
      meaning: item.meaning,
      pos: item.pos
    }));
    return {
      mode: 'double',
      pairs,
      words: shuffle(pairs, rng),
      sounds: shuffle(pairs, rng),
      meanings: shuffle(pairs, rng)
    };
  }

  function makeFamilyQuestion(family, rng) {
    if (!family || !Array.isArray(family.members) || family.members.length < 2) return null;
    const base = family.members.find((member) => member.word === family.base) || family.members[0];
    const allTargets = family.members.filter((member) => member.word !== base.word && member.meaning);
    const coreTargets = allTargets.filter((member) => member.core);
    const targets = coreTargets.length ? coreTargets : allTargets;
    if (!targets.length) return null;
    const target = targets[Math.floor(rng() * targets.length)];
    const options = shuffle(family.members.map((member) => ({
      text: member.word,
      correct: member.word === target.word,
      itemId: member.word,
      pos: member.pos || ''
    })), rng);
    return {
      type: 'family',
      title: '词族 / 词形',
      prompt: `“${base.word}”的同族词里，表示「${target.meaning.split(/[；;]/)[0]}」的是？`,
      item: target,
      itemWord: target.word,
      audio: base.word,
      options,
      explanation: `${family.title}：${family.note || ''}`
    };
  }

  function makeMatchQuestion(items, rng) {
    if (items.length < 4) return null;
    const picked = shuffle(items, rng).slice(0, 4);
    const pairs = picked.map((item, index) => ({
      id: `${item.id}-${index}`,
      word: item.word,
      meaning: item.meaning,
      phonetic: item.phonetic,
      pos: item.pos,
      item
    }));
    return {
      type: 'match',
      title: '听音连线',
      prompt: '先点发音，再点对应的中文意思；四组全部连上才算完成',
      pairs,
      meanings: shuffle(pairs, rng),
      explanation: '连线题按整组计分，连错会重新打开。'
    };
  }

  function makeMatchBoard(items, mode, rng, count = 6) {
    if (!Array.isArray(items) || items.length < 2) return null;
    const picked = shuffle(items, rng).slice(0, Math.min(count, items.length));
    const pairs = picked.map((item, index) => ({
      id: `${item.id}-${index}`,
      item,
      word: item.word,
      meaning: item.meaning,
      phonetic: item.phonetic,
      pos: item.pos
    }));
    const left = shuffle(pairs.map((pair) => ({ pairId: pair.id, kind: mode.startsWith('audio') ? 'audio' : 'word', pair })), rng);
    const right = shuffle(pairs.map((pair) => ({ pairId: pair.id, kind: mode === 'audio-en' ? 'word' : 'meaning', pair })), rng);
    return { mode, pairs, left, right };
  }

  function makeSeeQuestion(item) {
    return {
      type: 'see',
      title: '听音看义',
      prompt: '听发音，看单词 + 词义；按真实感受自评',
      item,
      audio: item.word,
      reveal: true,
      explanation: `${item.word} ${item.phonetic || ''} — ${item.meaning}`
    };
  }

  function buildQuestion(type, item, pool, rng) {
    switch (type) {
      case 'meaning':
        return makeMeaningQuestion(item, pool, rng);
      case 'word':
        return makeWordQuestion(item, pool, rng);
      case 'spelling':
        return makeSpellingQuestion(item);
      case 'dictation':
        return makeDictationQuestion(item, rng);
      case 'cloze':
        return makeClozeQuestion(item, pool, rng);
      case 'order':
        return makeOrderQuestion(item, rng);
      case 'synonym':
        return makeSynonymQuestion(item, pool, rng);
      case 'see':
        return makeSeeQuestion(item);
      default:
        return makeMeaningQuestion(item, pool, rng);
    }
  }

  root.ListeningQuestions = {
    mulberry32,
    shuffle,
    normalizeAnswer,
    spellingMatches,
    tokenizeSentence,
    makeMeaningQuestion,
    makeWordQuestion,
    makeSpellingQuestion,
    makeDictationQuestion,
    makeClozeQuestion,
    makeOrderQuestion,
    makeSynonymQuestion,
    makeMatchQuestion,
    makeMatchBoard,
    makeDoubleMatchBoard,
    makeContrastMatchBoard,
    makeWordFormQuestion,
    makeLookalikeQuestion,
    makeLookalikeMeanings,
    makeConfusionQuestion,
    makeFamilyQuestion,
    makeContrastQuestion,
    makeSongQuestion,
    makeSeeQuestion,
    buildQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
