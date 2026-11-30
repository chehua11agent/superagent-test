/* LISTEN//CET4 — 本地听力词汇练习页
 * 纯前端、零依赖；数据来自 data.js，SRS 与题目生成分别见 srs.js / questions.js。
 */
(function () {
  'use strict';

  const DATA = window.LISTENING_DATA;
  const SRS = window.ListeningSRS;
  const Q = window.ListeningQuestions;
  const STORE_KEY = 'cet4-listening-v1';
  const BACKUP_KEY = 'cet4-listening-v1-backup';
  const AUTOMATION = Boolean(navigator.webdriver);
  const DAY_MS = SRS.DAY_MS;

  if (!DATA || !SRS || !Q) {
    document.getElementById('app').innerHTML = '<div class="fatal">数据或脚本加载失败，请确认 data.js / srs.js / questions.js 与 index.html 在同一目录。</div>';
    return;
  }

  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const pct = (value) => `${Math.round((value || 0) * 100)}%`;

  function buildWordIndex() {
    const core = DATA.core.map((entry) => ({
      id: entry.w.toLowerCase(),
      word: entry.w,
      phonetic: entry.p,
      meaning: entry.m,
      pos: entry.pos,
      freqRank: entry.f,
      band: entry.b,
      theme: entry.t,
      handoutPage: entry.hp || null,
      familyId: entry.fam || null,
      examPriority: entry.ep ?? 0.5,
      priorityLabel: entry.pl || 'mid',
      culture: entry.cul || null,
      forms: entry.forms || [],
      visual: entry.tier === 'abstract' ? { kind: 'abstract', category: entry.c } : { kind: entry.tier === 'scene' ? 'scene' : 'object', category: entry.c },
      visualTier: entry.tier,
      root: null,
      collocations: [],
      examples: [],
      synonyms: [],
      seed: false,
      lesson: null
    }));
    const coreMap = new Map(core.map((item) => [item.id, item]));
    const seedMap = new Map();
    const packs = DATA.packs.map((pack) => {
      const words = pack.words.map((raw) => {
        const base = coreMap.get(raw.w.toLowerCase());
        const merged = Object.assign({}, base, {
          word: raw.w,
          phonetic: raw.p,
          meaning: raw.m,
          pos: raw.pos,
          freqRank: raw.f,
          band: raw.b,
          theme: raw.t,
          root: raw.root,
          collocations: raw.collocations || [],
          examples: raw.examples || [],
          synonyms: raw.synonyms || [],
          visual: raw.visual,
          visualTier: raw.visual && raw.visual.kind !== 'abstract' ? 'direct' : 'abstract',
          seed: true,
          lesson: pack.id
        });
        seedMap.set(merged.id, merged);
        return merged;
      });
      return Object.assign({}, pack, { words });
    });
    const all = core.map((item) => seedMap.get(item.id) || item);
    return { all, core, packs, byId: new Map(all.map((item) => [item.id, item])), seedMap };
  }

  const INDEX = buildWordIndex();
  const ALL = INDEX.all;
  const PACKS = INDEX.packs;
  const COMMON_ITEMS = (DATA.common && Array.isArray(DATA.common.words) ? DATA.common.words : []).map((entry) => ({ id: `common:${entry.w}`, word: entry.w, phonetic: entry.p || '', pos: entry.pos || '', meaning: entry.m || '', common: true }));
  const COMMON_BY_WORD = new Map(COMMON_ITEMS.map((item) => [item.word.toLowerCase(), item]));
  const FUNCTION_WORDS = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'for', 'with', 'and', 'or', 'at', 'by', 'from', 'as', 'is', 'are', 'be', 'it', 'this', 'that']);
  const HIGH_COUNT = ALL.filter((item) => item.examPriority >= 0.75).length;
  const FOCUS = DATA.focus || { pairs: [], notes: {} };
  const FOCUS_PAIRS = Array.isArray(FOCUS.pairs) ? FOCUS.pairs : [];
  const FOCUS_NOTES = FOCUS.notes && typeof FOCUS.notes === 'object' ? FOCUS.notes : {};
  const FAMILIES = Array.isArray(DATA.families) ? DATA.families : [];
  const FAMILY_BY_WORD = new Map();
  for (const family of FAMILIES) for (const member of family.members || []) FAMILY_BY_WORD.set(member.word.toLowerCase(), family);
  const CONTRAST_GROUPS = DATA.contrast && Array.isArray(DATA.contrast.groups) ? DATA.contrast.groups : [];
  const PLAYLISTS = Array.isArray(DATA.playlists) ? DATA.playlists : [];
  const SONG_CANDIDATES = PLAYLISTS.flatMap((playlist) => (playlist.songs || []).flatMap((song) => Object.keys(song.snippets || {}).map((word) => ({ playlist, song, line: song.snippets[word], item: INDEX.byId.get(word) })).filter((candidate) => candidate.item)));
  const CONTRAST_BY_WORD = new Map();
  for (const group of CONTRAST_GROUPS) for (const word of group.words || []) {
    const key = String(word.word).toLowerCase();
    if (!CONTRAST_BY_WORD.has(key)) CONTRAST_BY_WORD.set(key, []);
    CONTRAST_BY_WORD.get(key).push(group);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return SRS.createState();
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === SRS.VERSION) return parsed;
    } catch (error) {
      console.warn('读取进度失败', error);
    }
    try {
      const backup = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
      if (backup && backup.state && backup.state.version === SRS.VERSION) {
        console.warn('已从上一份本地备份恢复');
        return backup.state;
      }
    } catch (error) {
      console.warn('读取备份失败', error);
    }
    return SRS.createState();
  }

  function saveState() {
    try {
      const previous = localStorage.getItem(STORE_KEY);
      if (previous) {
        try {
          const parsed = JSON.parse(previous);
          if (parsed && parsed.version === SRS.VERSION && Object.keys(parsed.words || {}).length > 0) {
            localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: Date.now(), state: parsed }));
          }
        } catch (error) { /* ignore invalid previous */ }
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('保存进度失败', error);
    }
  }

  function backupInfo() {
    try {
      const backup = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
      if (!backup || !backup.state) return null;
      return { at: backup.at || 0, words: Object.keys(backup.state.words || {}).length };
    } catch (error) {
      return null;
    }
  }

  function restoreBackup() {
    try {
      const backup = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
      if (!backup || !backup.state) { toast('还没有可恢复的本地备份。'); return; }
      applyImportedState(backup.state);
      toast('已恢复上一份本地备份。');
    } catch (error) {
      toast('备份恢复失败。');
    }
  }

  function demoState() {
    const now = Date.now();
    const s = SRS.createState(now);
    const seen = ALL.slice(0, 980);
    seen.forEach((item, index) => {
      const ws = SRS.createWordState();
      const correct = 5 + (index % 7);
      const wrong = index % 5;
      ws.seen = correct + wrong;
      ws.correct = correct;
      ws.wrong = wrong;
      ws.box = 1 + (index % 5);
      ws.streak = index % 6;
      ws.lastSeen = now - (index % 12) * DAY_MS;
      ws.due = index % 3 === 0 ? now - (1 + (index % 5)) * DAY_MS : now + (index % 9) * DAY_MS;
      s.words[item.id] = ws;
    });
    for (const item of ALL.filter((entry) => entry.seed)) {
      const ws = s.words[item.id] || SRS.createWordState();
      ws.seen = Math.max(ws.seen, 6);
      ws.correct = Math.max(ws.correct, 5);
      ws.wrong = Math.max(ws.wrong, 1);
      ws.box = Math.max(ws.box, 4);
      ws.streak = Math.max(ws.streak, 3);
      s.words[item.id] = ws;
    }
    const rates = { meaning: 0.81, word: 0.74, spelling: 0.68, order: 0.58, synonym: 0.63, match: 0.72, see: 0.86 };
    const byType = {};
    for (const [type, rate] of Object.entries(rates)) {
      const total = 22 + (type.length % 5) * 4;
      byType[type] = { total, correct: Math.round(total * rate) };
    }
    s.history = { total: 186, correct: 143, byType, daily: {} };
    for (let i = 0; i < 7; i += 1) {
      const key = SRS.dayKey(now - i * DAY_MS);
      s.history.daily[key] = { total: 18 + (i % 4) * 6, correct: 14 + (i % 3) * 4 };
    }
    s.diagnosis = {
      confusions: {
        'aboard|abroad': { count: 3, lastAt: now - 2 * DAY_MS },
        'altitude|attitude': { count: 2, lastAt: now - DAY_MS },
        'contact|contract': { count: 2, lastAt: now - 3 * DAY_MS }
      },
      errors: { confusion: 7, partial: 5, spelling: 3, listening: 6 }
    };
    const injected = {
      aboard: [{ type: 'meaning', chosen: 'abroad', at: now - 2 * DAY_MS }],
      abroad: [{ type: 'meaning', chosen: 'aboard', at: now - 2 * DAY_MS }],
      altitude: [{ type: 'meaning', chosen: 'attitude', at: now - DAY_MS }],
      attitude: [{ type: 'meaning', chosen: 'altitude', at: now - DAY_MS }],
      contract: [{ type: 'spelling', chosen: null, at: now - 3 * DAY_MS }],
      contact: [{ type: 'meaning', chosen: 'contract', at: now - 3 * DAY_MS }],
      environment: [{ type: 'meaning', chosen: null, at: now - 4 * DAY_MS }],
      departure: [{ type: 'spelling', chosen: null, at: now - 2 * DAY_MS }]
    };
    for (const [id, mistakes] of Object.entries(injected)) {
      if (s.words[id]) s.words[id].mistakes = mistakes;
    }
    s.createdAt = now - 6 * DAY_MS;
    s.day = 7;
    return s;
  }

  const params = new URLSearchParams(location.search);
  let state = params.get('demo') === '1' ? demoState() : loadState();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  let screen = 'home';
  let session = null;
  let quick = null;
  let matchBoard = null;
  let detailId = null;
  let playlistView = null;
  let detailSong = null;
  let todayRun = null;
  let customRun = null;
  let customConfig = { types: ['meaning', 'word', 'spelling', 'cloze', 'dictation', 'song'], count: 10, warmup: 'none' };
  let detailOrigin = 'library';
  let voices = [];
  let rng = Q.mulberry32(Date.now() % 0xffffff);
  let toastTimer = null;
  let speaking = false;

  const ui = {
    libraryQuery: '',
    libraryFilter: 'all',
    libraryLimit: 80,
    settingsNote: '',
    syncCode: '',
    contrastQuery: '',
    contrastLimit: 24,
    playlistError: '',
    playlistLimit: 30,
    manualWords: null
  };

  function todayKey() {
    return SRS.dayKey(Date.now());
  }

  function streakDays() {
    let streak = 0;
    const now = Date.now();
    for (let i = 0; i < 365; i += 1) {
      const key = SRS.dayKey(now - i * DAY_MS);
      const day = state.history.daily[key];
      if (day && day.total > 0) streak += 1;
      else if (i > 0) break;
    }
    return streak;
  }

  function currentDay() {
    const elapsed = Math.floor((Date.now() - state.createdAt) / DAY_MS);
    return Math.max(1, Math.min(15, elapsed + 1));
  }

  function stats() {
    return SRS.masteryStats(ALL, state, Date.now());
  }

  function packStats(pack) {
    return SRS.masteryStats(pack.words, state, Date.now());
  }

  function displayVoiceName(voice) {
    return `${voice.name.replace(/Microsoft |Google /g, '')} · ${voice.lang}`;
  }

  function refreshVoices() {
    if (!('speechSynthesis' in window)) {
      voices = [];
      return;
    }
    voices = window.speechSynthesis.getVoices().filter((voice) => /^en/i.test(voice.lang));
    if (!state.settings.voice && voices.length) {
      const preferred = voices.find((voice) => /en-US/i.test(voice.lang)) || voices[0];
      state.settings.voice = preferred.voiceURI;
      saveState();
    }
    if (screen === 'settings') render();
  }

  let fallbackAudio = null;
  let speechStartedTimer = null;

  function stopFallbackAudio() {
    if (fallbackAudio) {
      try { fallbackAudio.pause(); fallbackAudio.currentTime = 0; } catch (error) { /* ignore */ }
      fallbackAudio = null;
    }
  }

  let exampleAudioLoading = false;
  let pendingExampleAudio = null;
  function loadExampleAudio() {
    if (window.EXAMPLE_AUDIO || exampleAudioLoading) return;
    exampleAudioLoading = true;
    const script = document.createElement('script');
    script.src = 'example-audio.js';
    script.onload = () => {
      exampleAudioLoading = false;
      if (pendingExampleAudio) { const text = pendingExampleAudio; pendingExampleAudio = null; playExampleSample(text); }
    };
    script.onerror = () => { exampleAudioLoading = false; console.warn('例句音频加载失败'); };
    document.head.appendChild(script);
  }

  function playExampleSample(text) {
    const uri = window.EXAMPLE_AUDIO && window.EXAMPLE_AUDIO[text];
    if (!uri) return false;
    stopFallbackAudio();
    setSpeaking(true);
    const audio = new Audio(uri);
    audio.playbackRate = Math.max(0.5, Math.min(1.5, state.settings.rate || 0.9));
    audio.onended = () => setSpeaking(false);
    audio.onerror = () => setSpeaking(false);
    audio.play().catch(() => setSpeaking(false));
    return true;
  }

  let preferredOnlineTts = null;

  function fallbackSpeak(text, options = {}, onFail = null) {
    stopFallbackAudio();
    setSpeaking(true);
    const value = String(text || '').trim();
    if (!value) { setSpeaking(false); return; }
    const singleWord = !/\s/.test(value);
    const youdao = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(value)}&type=2`;
    const baidu = `https://fanyi.baidu.com/gettts?lan=en&text=${encodeURIComponent(value)}&spd=3&source=web`;
    const urls = singleWord ? [youdao, baidu] : [baidu, youdao];
    if (preferredOnlineTts === 'youdao' && urls[0] !== youdao) urls.reverse();
    if (preferredOnlineTts === 'baidu' && urls[0] !== baidu) urls.reverse();
    let index = 0;
    const tryNext = () => {
      if (index >= urls.length) {
        setSpeaking(false);
        if (onFail) onFail();
        else toast('在线发音加载失败，请检查网络或换 Chrome / Edge。');
        return;
      }
      const audio = new Audio(urls[index++]);
      fallbackAudio = audio;
      audio.playbackRate = Math.max(0.5, Math.min(1.5, options.rate || state.settings.rate || 0.9));
      audio.onended = () => { setSpeaking(false); };
      audio.onerror = tryNext;
      const thisUrl = audio.src;
      audio.play().then(() => { preferredOnlineTts = thisUrl.includes('youdao') ? 'youdao' : 'baidu'; }).catch((error) => {
        if (error && error.name === 'NotAllowedError') { setSpeaking(false); return; }
        tryNext();
      });
    };
    tryNext();
  }

  function playAudioUrl(url) {
    stopFallbackAudio();
    setSpeaking(true);
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.5, Math.min(1.5, state.settings.rate || 0.9));
    audio.onended = () => setSpeaking(false);
    audio.onerror = () => setSpeaking(false);
    audio.play().catch(() => setSpeaking(false));
  }

  async function enableKokoro() {
    if (!window.KokoroVoice) { toast('离线语音脚本未加载，请刷新。'); return; }
    if (state.settings.offlineVoice && window.KokoroVoice.isReady()) { toast('离线语音已启用。'); return; }
    toast('开始下载离线语音，约 110MB…');
    try {
      await window.KokoroVoice.load((progress) => {
        if (progress && typeof progress.progress === 'number') toast(`离线语音下载 ${Math.round(progress.progress)}%`);
      });
      state.settings.offlineVoice = true;
      saveState();
      toast('离线语音已启用，之后可离线使用。');
      render();
    } catch (error) {
      console.warn(error);
      toast('离线语音加载失败，可能网络或浏览器不支持 WebAssembly。');
    }
  }

  function speakKokoro(text, options = {}) {
    if (!window.KokoroVoice) { toast('离线语音脚本未加载。'); return; }
    stopFallbackAudio();
    setSpeaking(true);
    window.KokoroVoice.speak(text, state.settings.rate || 1).then((url) => {
      playAudioUrl(url);
    }).catch((error) => {
      console.warn(error);
      setSpeaking(false);
      toast('离线语音生成失败，已切回在线发音。');
      fallbackSpeak(text, options, () => {
        if (state.settings.systemTtsFallback) speakSystem(text, options);
      });
    });
  }

  function speak(text, options = {}) {
    if (!text) return;
    stopFallbackAudio();
    clearTimeout(speechStartedTimer);
    if (state.settings.offlineVoice) { speakKokoro(text, options); return; }
    if (playExampleSample(text)) return;
    if (!window.EXAMPLE_AUDIO && /[.!?]/.test(String(text))) {
      pendingExampleAudio = text;
      loadExampleAudio();
      toast('例句音频加载中…');
      return;
    }
    if (state.settings.onlineTts !== false) {
      fallbackSpeak(text, options, () => {
        if (state.settings.systemTtsFallback) speakSystem(text, options);
        else toast('在线发音不可用；不想听机械音的话先检查网络。');
      });
      return;
    }
    speakSystem(text, options);
  }

  function speakSystem(text, options = {}) {
    if (!text) return;
    clearTimeout(speechStartedTimer);
    if (!('speechSynthesis' in window) || !voices.length) {
      fallbackSpeak(text, options);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = voices.find((item) => item.voiceURI === state.settings.voice) || voices[0];
      if (voice) utterance.voice = voice;
      utterance.lang = voice ? voice.lang : 'en-US';
      utterance.rate = options.rate || state.settings.rate || 0.9;
      utterance.pitch = options.pitch || 1;
      utterance.volume = typeof state.settings.volume === 'number' ? state.settings.volume : 1;
      let started = false;
      utterance.onstart = () => { started = true; setSpeaking(true); };
      utterance.onend = () => { setSpeaking(false); };
      utterance.onerror = () => {
        setSpeaking(false);
        if (!started) fallbackSpeak(text, options);
      };
      window.speechSynthesis.speak(utterance);
      speechStartedTimer = setTimeout(() => {
        if (!started) {
          try { window.speechSynthesis.cancel(); } catch (error) { /* ignore */ }
          fallbackSpeak(text, options);
        }
      }, 900);
    } catch (error) {
      setSpeaking(false);
      fallbackSpeak(text, options);
    }
  }

  function setSpeaking(value) {
    speaking = value;
    document.body.classList.toggle('is-speaking', value);
  }

  function toast(message) {
    const node = document.getElementById('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 2600);
  }

  let audioContext = null;
  function sfx(kind) {
    if (!state.settings.sfx) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioContext = audioContext || new Ctx();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.connect(gain);
      gain.connect(audioContext.destination);
      if (kind === 'correct') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (kind === 'wrong') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.28);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.025, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.07);
      }
    } catch (error) {
      /* 音效失败不影响练习 */
    }
  }

  function ringSvg(value, label, size = 132) {
    const radius = size / 2 - 9;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - Math.max(0, Math.min(1, value)));
    return `
      <svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)} ${pct(value)}">
        <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke-width="8" />
        <circle class="ring-value" cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke-width="8"
          stroke-linecap="round" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})" />
        <text x="50%" y="48%" text-anchor="middle" class="ring-number">${pct(value)}</text>
        <text x="50%" y="62%" text-anchor="middle" class="ring-label">${esc(label)}</text>
      </svg>`;
  }

  function statCard(label, value, hint, tone = '') {
    return `<div class="stat-card ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(hint)}</small></div>`;
  }

  function focusFor(item) {
    const note = FOCUS_NOTES[item.id] || null;
    const pairs = FOCUS_PAIRS.filter((pair) => (pair.words || []).map((word) => word.toLowerCase()).includes(item.id));
    return { note, pairs };
  }

  function focusSearchText(item) {
    const { note, pairs } = focusFor(item);
    return [
      note ? `${note.title} ${note.note}` : '',
      ...pairs.map((pair) => `${pair.title} ${pair.difference} ${pair.memory} ${(pair.examples || []).map((example) => example.en).join(' ')}`)
    ].join(' ');
  }

  function hoverify(text) {
    const raw = String(text == null ? '' : text);
    let out = '';
    let last = 0;
    for (const match of raw.matchAll(/[A-Za-z][A-Za-z'-]{1,}/g)) {
      out += esc(raw.slice(last, match.index));
      out += `<span class="dict-term" data-word="${esc(match[0].toLowerCase())}">${esc(match[0])}</span>`;
      last = match.index + match[0].length;
    }
    return out + esc(raw.slice(last));
  }

  function focusBlock(item, compact = false) {
    const { note, pairs } = focusFor(item);
    if (!note && !pairs.length) return '';
    return `<div class="focus-box ${compact ? 'focus-compact' : ''}">
      ${note ? `<div class="focus-item"><span>重点讲解</span><h4>${esc(note.title)}</h4><p>${hoverify(note.note)}</p>${note.example && !compact ? `<p class="example-en">${hoverify(note.example.en)}</p><p class="example-zh">${esc(note.example.zh)}</p>` : ''}</div>` : ''}
      ${pairs.map((pair) => `<div class="focus-item"><span>易混辨析</span><h4>${esc(pair.title)}</h4><p>${hoverify(pair.difference)}</p><p class="focus-memory"><span class="trick-label">邪门记忆</span>${hoverify(pair.memory)}</p>${!compact && pair.examples && pair.examples[0] ? `<p class="example-en">${hoverify(pair.examples[0].en)}</p><p class="example-zh">${esc(pair.examples[0].zh)}</p>` : ''}</div>`).join('')}
    </div>`;
  }

  function mistakeCount(item) {
    const ws = SRS.wordState(state, item.id);
    return Array.isArray(ws.mistakes) ? ws.mistakes.length : 0;
  }

  function familyFor(item) {
    return FAMILY_BY_WORD.get(item.word.toLowerCase()) || null;
  }

  function familyBlock(item, compact = false) {
    const family = familyFor(item);
    if (!family) return '';
    return `<div class="family-box ${compact ? 'family-compact' : ''}">
      <div class="family-head"><span>词族 / 词形</span><strong>${esc(family.title)}</strong></div>
      <p class="family-note">${esc(family.note || '')}</p>
      ${family.formExample ? `<p class="family-form-example">例：${hoverify(family.formExample.sentence)} <mark>${esc(family.formExample.answer)}</mark></p>` : ''}
      <div class="family-members">
        ${family.members.map((member) => {
          const core = INDEX.byId.get(member.word);
          return `<button class="family-member ${member.word === item.word ? 'current' : ''}" data-action="${core ? 'open-detail' : 'play-word'}" data-id="${esc(core ? core.id : member.word)}" ${core ? '' : 'disabled'}>
            <strong>${esc(member.word)}</strong><small>${esc(member.pos || '')}</small><span>${esc(member.meaning)}</span>
          </button>`;
        }).join('')}
      </div>
      <button class="ghost-btn small" data-action="start-family" data-family="${esc(family.id)}">练这个词族</button>
    </div>`;
  }

  function contrastGroupsFor(item) {
    return CONTRAST_BY_WORD.get(item.word.toLowerCase()) || [];
  }

  function contrastBlock(item, compact = false) {
    const groups = contrastGroupsFor(item).slice(0, compact ? 1 : 2);
    if (!groups.length) return '';
    return `<div class="contrast-box ${compact ? 'contrast-compact' : ''}">
      ${groups.map((group) => `<div class="contrast-item">
        <div class="contrast-head"><span>近义对比</span><strong>${esc(group.description || group.words.slice(0, 4).map((word) => word.word).join(' / '))}</strong></div>
        <div class="contrast-words">
          ${group.words.slice(0, compact ? 5 : 7).map((word) => {
            const core = INDEX.byId.get(word.word);
            return `<button class="contrast-word ${word.word === item.word ? 'current' : ''}" data-action="${core ? 'open-detail' : 'play-word'}" data-id="${esc(core ? core.id : word.word)}" ${core ? '' : 'disabled'}>
              <strong>${esc(word.word)}</strong><small>${esc(word.pos || '')}</small><span>${esc(word.definition || word.meaning || '')}</span>
            </button>`;
          }).join('')}
        </div>
        <div class="contrast-actions"><button class="ghost-btn small" data-action="start-contrast" data-group="${esc(group.id)}">自测这组</button><button class="ghost-btn small" data-action="nav" data-screen="contrast">打开辨析库</button></div>
      </div>`).join('')}
    </div>`;
  }

  function findPlaylist(url, platform = 'auto') {
    const value = String(url || '').trim();
    let match = value.match(/qq-[0-9]+/i);
    if (match) return PLAYLISTS.find((playlist) => playlist.id === match[0]) || null;
    match = value.match(/ne-[0-9]+/i);
    if (match) return PLAYLISTS.find((playlist) => playlist.id === match[0]) || null;
    match = value.match(/(?:playlist\/|disstid=)([0-9]+)/i);
    if (match) return PLAYLISTS.find((playlist) => playlist.platform === 'qq' && playlist.id === `qq-${match[1]}`) || null;
    match = value.match(/(?:playlist\?id=|playlist\/)([0-9]+)/i);
    if (match) return PLAYLISTS.find((playlist) => playlist.platform === 'netease' && playlist.id === `ne-${match[1]}`) || null;
    if (platform === 'qq' || platform === 'netease') return PLAYLISTS.find((playlist) => playlist.platform === platform && value.includes(playlist.id)) || null;
    return null;
  }

  function openPlaylist(url, platform = 'auto') {
    const found = findPlaylist(url, platform);
    if (found) {
      playlistView = found;
      ui.playlistError = '';
      ui.playlistLimit = 30;
    } else {
      playlistView = null;
      ui.playlistError = '这个歌单还没缓存。静态页不能跨域抓 QQ/网易云页面；先用导入脚本生成索引，或直接粘贴歌名/歌词做即时匹配。';
    }
    render();
  }

  function matchTextToWords(text) {
    const known = new Set(ALL.map((item) => item.id));
    const tokens = String(text || '').toLowerCase().replace(/[’]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || [];
    return [...new Set(tokens.filter((token) => known.has(token)))].map((id) => INDEX.byId.get(id)).filter(Boolean);
  }

  function renderPlaylistSongs(playlist) {
    const visible = playlist.songs.slice(0, ui.playlistLimit);
    return `<article class="playlist-card">
      <div class="playlist-head">
        <div><span class="eyebrow small">${playlist.platform === 'qq' ? 'QQ MUSIC' : 'NETEASE'}</span><h2>${esc(playlist.title)}</h2><p>${esc(playlist.owner || '')} · ${playlist.songs.length} 首</p></div>
        <a class="ghost-btn small" href="${esc(playlist.url)}" target="_blank" rel="noopener">打开官方歌单</a>
      </div>
      <div class="playlist-songs">
        ${visible.map((song) => `<div class="playlist-song">
          <div class="playlist-song-title"><strong>${hoverify(song.title)}</strong><span>${hoverify(song.artist)}</span></div>
          <div class="playlist-word-chips">${(song.words || []).map((id) => {
            const item = INDEX.byId.get(id);
            return item ? `<button class="word-chip" data-action="open-detail" data-id="${esc(item.id)}" data-playlist="${esc(playlist.id)}" data-song="${esc(song.id || song.mid || song.title)}">${esc(item.word)}<small>${esc(item.pos || '')}</small></button>` : '';
          }).join('') || '<span class="muted">这首歌没有命中四级词</span>'}</div>
          <a class="playlist-song-link" href="${esc(song.url)}" target="_blank" rel="noopener">听这首歌 →</a>
        </div>`).join('')}
      </div>
      ${playlist.songs.length > visible.length ? `<button class="ghost playlist-more" data-action="playlist-more">再显示 ${Math.min(30, playlist.songs.length - visible.length)} 首（已显示 ${visible.length} / ${playlist.songs.length}）</button>` : `<p class="panel-note">已显示全部 ${playlist.songs.length} 首。</p>`}
      <p class="panel-note">只显示命中的四级词和官方跳转，不存歌词全文；匹配基于歌名/歌手和歌词索引。</p>
    </article>`;
  }

  function renderPlaylists() {
    const playlist = playlistView;
    return `<section class="section-head">
      <div><span class="eyebrow small">MUSIC × VOCAB</span><h2>听歌学词</h2></div>
      <span class="muted">${PLAYLISTS.length} 个已缓存歌单 · 只做索引和跳转</span>
    </section>
    <div class="playlist-import">
      <select id="playlist-platform" class="search-input playlist-platform"><option value="auto">自动识别</option><option value="qq">QQ 音乐</option><option value="netease">网易云</option></select>
      <input id="playlist-url" class="search-input" type="url" placeholder="粘贴 QQ 音乐 / 网易云歌单链接…" autocomplete="off" />
      <button class="primary" data-action="playlist-open">打开</button>
    </div>
    <p class="panel-note">公开歌单会生成歌名 + 四级词索引；当前静态版只读已缓存歌单，不跨域抓页面、不嵌歌词/音频。</p>
    <div class="playlist-samples">
      ${PLAYLISTS.map((entry) => `<button class="playlist-sample" data-action="playlist-demo" data-id="${esc(entry.id)}">
        <span>${entry.platform === 'qq' ? 'QQ 音乐' : '网易云'}</span><strong>${esc(entry.title)}</strong><small>${entry.songs.length} 首 · ${new Set(entry.songs.flatMap((song) => song.words || [])).size} 个四级词</small>
      </button>`).join('')}
    </div>
    ${ui.playlistError ? `<div class="playlist-error">${esc(ui.playlistError)}</div>` : ''}
    ${playlist ? renderPlaylistSongs(playlist) : ''}
    <div class="manual-match">
      <div class="panel-head"><h3>粘贴歌名 / 歌词，临时匹配</h3><span>不保存原文</span></div>
      <textarea id="manual-lyrics" rows="4" placeholder="把一首歌的歌名/歌词粘进来，自动标出里面的四级词…"></textarea>
      <div class="field-row"><button class="ghost" data-action="playlist-match">匹配四级词</button></div>
      ${ui.manualWords ? `<div class="manual-words">${ui.manualWords.map((item) => `<button class="word-chip" data-action="open-detail" data-id="${esc(item.id)}">${esc(item.word)}<small>${esc(item.pos || '')}</small></button>`).join('') || '<span class="muted">没有命中四级词</span>'}</div>` : ''}
    </div>`;
  }

  function filteredContrastGroups() {
    const query = ui.contrastQuery.trim().toLowerCase();
    if (!query) return CONTRAST_GROUPS;
    return CONTRAST_GROUPS.filter((group) => {
      const text = [
        group.description,
        ...group.words.map((word) => `${word.word} ${word.definition} ${word.meaning}`)
      ].join(' ').toLowerCase();
      return text.includes(query);
    });
  }

  function renderContrast() {
    const groups = filteredContrastGroups();
    const visible = groups.slice(0, ui.contrastLimit);
    return `
      <section class="section-head">
        <div><span class="eyebrow small">CONTRAST LAB</span><h2>近义辨析库</h2></div>
        <div class="field-row"><button class="ghost" data-action="start-contrast-match">相近词配对</button><span class="muted">${CONTRAST_GROUPS.length} 组近义词 · 集中对比 + 自测</span></div>
      </section>
      <div class="library-toolbar">
        <input id="contrast-search" class="search-input" type="search" placeholder="搜一个词 / 中文意思 / 用法区别…" value="${esc(ui.contrastQuery)}" autocomplete="off" />
        <span class="library-count">${groups.length} 组</span>
      </div>
      <div id="contrast-list" class="contrast-list">
        ${visible.map((group) => `<article class="contrast-card">
          <div class="contrast-card-head"><div><span class="badge badge-muted">${group.coreCount} 个核心词</span><h3>${esc(group.description || group.words.slice(0, 4).map((word) => word.word).join(' / '))}</h3></div><button class="primary small" data-action="start-contrast" data-group="${esc(group.id)}">自测这组</button></div>
          <div class="contrast-words">
            ${group.words.map((word) => {
              const core = INDEX.byId.get(word.word);
              return `<button class="contrast-word" data-action="${core ? 'open-detail' : 'play-word'}" data-id="${esc(core ? core.id : word.word)}" ${core ? '' : 'disabled'}>
                <strong>${esc(word.word)}</strong><small>${esc(word.pos || '')}</small><span>${esc(word.definition || word.meaning || '')}</span>
              </button>`;
            }).join('')}
          </div>
        </article>`).join('')}
      </div>
      ${visible.length < groups.length ? `<button class="ghost load-more" data-action="contrast-more">再显示 ${Math.min(24, groups.length - visible.length)} 组</button>` : ''}`;
  }

  function startContrastDrill(groupId) {
    const group = CONTRAST_GROUPS.find((entry) => entry.id === groupId);
    if (!group) return;
    const questions = [];
    for (let i = 0; i < 6; i += 1) {
      const question = Q.makeContrastQuestion(group, rng);
      if (!question) break;
      const core = INDEX.byId.get(question.itemWord) || group.words.map((word) => INDEX.byId.get(word.word)).find(Boolean);
      if (!core) break;
      question.item = core;
      questions.push(question);
    }
    if (!questions.length) {
      toast('这组暂时没有可出的题。');
      return;
    }
    session = {
      mode: 'contrast',
      packId: null,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function hoverifyPhrase(text) {
    const raw = String(text == null ? '' : text);
    return `<span class="dict-term dict-phrase" data-phrase="${esc(raw)}">${esc(raw)}</span>`;
  }

  function cultureFor(item) {
    return item.culture || (DATA.culture && DATA.culture[item.id]) || null;
  }

  function formsBlock(item, compact = false) {
    const forms = Array.isArray(item.forms) ? item.forms : [];
    if (!forms.length) return '';
    return `<div class="forms-box ${compact ? 'forms-compact' : ''}"><span class="forms-label">词形变化</span><div class="forms-chips">${forms.map((form) => `<button class="word-chip" data-action="dict-play" data-dict-play="${esc(form.w)}"><small>${esc(form.label)}</small>${esc(form.w)}</button>`).join('')}</div></div>`;
  }

  function cultureBlock(item, compact = false) {
    const culture = cultureFor(item);
    if (!culture || !culture.hooks || !culture.hooks.length) return '';
    const hooks = compact ? culture.hooks.slice(0, 1) : culture.hooks;
    return `<div class="culture-box ${compact ? 'culture-compact' : ''}">
      <div class="culture-head"><span>流行文化联想</span>${(culture.tags || []).map((tag) => `<em>${esc(tag)}</em>`).join('')}</div>
      ${hooks.map((hook) => `<div class="culture-hook"><strong>${hoverify(hook.title)}</strong><p>${hoverify(hook.text)}</p></div>`).join('')}
      ${(culture.music || []).length && !compact ? `<div class="music-links">${culture.music.map((track) => `<span>${esc(track.title)}</span><a href="https://y.qq.com/n/ryqq/search?w=${encodeURIComponent(track.query)}" target="_blank" rel="noopener">QQ音乐</a><a href="https://music.163.com/#/search/m/?s=${encodeURIComponent(track.query)}&type=1" target="_blank" rel="noopener">网易云</a>`).join('')}</div>` : ''}
      ${compact ? '' : '<p class="culture-note">这是帮助记忆的联想，不是词源或考试定义；音乐只给官方搜索入口，不嵌入歌词/音频。</p>'}
    </div>`;
  }

  function visualBadge(item) {
    if (!item.visual || item.visual.kind === 'abstract') {
      return '<span class="badge badge-muted">词 DNA</span>';
    }
    return `<span class="badge badge-visual">${item.visual.kind === 'scene' ? '场景候选' : '可配图'}</span>`;
  }

  const CATEGORY_EMOJI = { person: '👤', body: '🫀', animal: '🐾', plant: '🌱', food: '🍽️', clothing: '🧥', home: '🏠', place: '📍', transport: '🚉', device: '🔌', nature: '🌿', sport: '🏅', action: '🏃', emotion: '💭', color: '🎨', object: '📦', concept: '✦', technology: '💻' };

  function visualTile(item) {
    if (!item.visual || item.visual.kind === 'abstract') {
      return `
        <div class="dna-visual">
          <span class="dna-kicker">WORD DNA</span>
          <strong>${esc(item.root && (item.root.form || item.root.note) ? '词根 + 搭配 + 例句' : '搭配 + 例句')}</strong>
          <small>抽象词不硬配图，改用词根和语境建立联系。</small>
        </div>`;
    }
    const emoji = item.visual.emoji || CATEGORY_EMOJI[item.visual.category] || '✦';
    return `
      <div class="visual-tile" data-category="${esc(item.visual.category || 'object')}">
        <span class="visual-emoji" aria-hidden="true">${esc(emoji)}</span>
        <span class="visual-caption">${esc(item.visual.category || 'visual')}</span>
      </div>`;
  }

  function dnaBlock(item, compact = false) {
    const root = item.root && (item.root.form || item.root.note)
      ? `<div class="dna-line"><span>词根</span><strong>${esc(item.root.form || '')}</strong><p>${esc(item.root.note || item.root.meaning || '')}</p></div>`
      : '';
    const collocations = item.collocations && item.collocations.length
      ? `<div class="dna-line"><span>搭配</span><div class="chips">${item.collocations.map((c) => `<em>${hoverifyPhrase(c)}</em>`).join('')}</div></div>`
      : '';
    const example = item.examples && item.examples[0]
      ? `<div class="dna-line"><span>例句</span><p class="example-en">${hoverify(item.examples[0].en)}</p><p class="example-zh">${esc(item.examples[0].zh)}</p></div>`
      : '';
    const senses = (item.meaning || '').split(/[；;]/).map((sense) => sense.trim()).filter(Boolean);
    const sensesLine = senses.length > 1
      ? `<div class="dna-line"><span>多义</span><div class="chips">${senses.map((sense) => `<em>${esc(sense)}</em>`).join('')}</div></div>`
      : '';
    if (!root && !collocations && !example && !sensesLine) {
      if (compact) return '';
      return `<div class="dna-empty">这个词的精讲卡还在下一批数据里：先用发音 + 释义建立第一遍联系。</div>`;
    }
    return `<div class="dna ${compact ? 'dna-compact' : ''}">${sensesLine}${root}${collocations}${example}</div>`;
  }

  function exampleAudioButton(item) {
    if (!item.examples || !item.examples[0]) return '';
    return `<button class="ghost-btn small" data-action="play-example" data-id="${esc(item.id)}">听例句</button>`;
  }

  function renderHome() {
    const s = stats();
    const day = currentDay();
    const streak = streakDays();
    const due = s.due;
    return `
      <section class="hero">
        <div class="hero-copy">
          <span class="eyebrow"><i></i> CET-4 · LISTENING VOCAB</span>
          <h1>15 天，把耳朵<br /><em>叫醒。</em></h1>
          <p class="lede">听音 → 词义 / 拼写。2607 个四级核心词按掌握度加权抽题，错词优先、按需 TTS；不做游戏，只做能每天打开的训练台。</p>
          <div class="hero-actions">
            <button class="primary big" data-action="start-today">开始今日测验 <span>→</span></button>
            <button class="ghost" data-action="start-today-heavy">加量版 ×2</button>
            <button class="ghost" data-action="nav" data-screen="quick">速测 / 词汇量</button>
            <button class="ghost" data-action="open-custom">自定义测验</button>
          </div>
          <div class="matching-strip">
            <button class="ghost" data-action="start-matching" data-mode="en-zh">英文 ↔ 中文 连连看</button>
            <button class="ghost" data-action="start-matching" data-mode="audio-en">语音 ↔ 英文</button>
            <button class="ghost" data-action="start-matching" data-mode="audio-zh">语音 ↔ 中文</button>
            <button class="ghost" data-action="start-matching" data-mode="double">双连线：英文 + 读音 + 中文</button>
          </div>
          <div class="hero-meta">
            <span>${DATA.meta.coreCount} 词库</span>
            <span>${DATA.meta.seedCount} 精讲种子</span>
            <span>${PACKS.length} 个主题包</span>
            <span>${DATA.meta.coverage.visualizable} 个直接可配图</span>
            <span>讲义覆盖 ${DATA.meta.handout ? DATA.meta.handout.matchedCore : 0} / ${DATA.meta.coreCount}</span>
            <span>高频 ${HIGH_COUNT} 词</span>
          </div>
        </div>
        <div class="hero-panel">
          <div class="hero-panel-head"><span>今日掌握度</span><span class="live-dot">LIVE</span></div>
          <div class="hero-ring-wrap">
            ${ringSvg(s.mastery, '全词库')}
            <div class="hero-ring-side">
              <div><strong>${s.seen}</strong><span>已见</span></div>
              <div><strong>${s.mastered}</strong><span>已掌握</span></div>
              <div><strong>${due}</strong><span>待复习</span></div>
            </div>
          </div>
          <div class="day-progress">
            <div class="day-progress-head"><span>DAY ${day} / 15</span><span>${streak} 天连续</span></div>
            <div class="day-dots">${Array.from({ length: 15 }, (_, i) => `<i class="${i < day ? 'done' : i === day - 1 ? 'now' : ''}"></i>`).join('')}</div>
          </div>
        </div>
      </section>

      <section class="quick-banner">
        <div>
          <span class="eyebrow small">COLD START · 3–5 MIN</span>
          <h3>先花几分钟，量一下你现在认识多少</h3>
          <p>按词频带抽 125 个词，看词选正确意思（选项是形近词的意思），估算词汇量并初始化复习队列。想全过 2607 词也可以，随时能停。</p>
        </div>
        <div class="quick-actions">
          <button class="ghost" data-action="nav" data-screen="sweep">进入快测</button>
          ${state.sweep?.estimate ? `<span class="quick-baseline">上次基线：约 ${state.sweep.estimate.estimate} 词</span>` : state.sweep && !state.sweep.done && state.sweep.index > 0 ? `<span class="quick-baseline">快测进行中 ${state.sweep.index} / ${state.sweep.queue.length}</span>` : '<span class="quick-baseline">还没测过</span>'}
        </div>
      </section>

      <section class="stat-row">
        ${statCard('今日待复习', due, '错词会优先回到队列', 'tone-cyan')}
        ${statCard('已掌握', `${s.mastered}`, `占全库 ${pct(s.masteredRate)}`, 'tone-green')}
        ${statCard('薄弱词', s.weak, '答错且掌握度低', 'tone-pink')}
        ${statCard('总正确率', pct(s.accuracy), `${state.history.total} 次作答`, 'tone-violet')}
      </section>

      <section class="section-head">
        <div><span class="eyebrow small">TODAY'S MIX</span><h2>今日混合训练</h2></div>
        <span class="muted">加权抽题 · 错词优先 · 15 题一组</span>
      </section>
      <section class="mix-card">
        <div class="mix-main">
          <div class="mix-orbit" aria-hidden="true"><span></span><span></span><span></span><strong>15</strong></div>
          <div>
            <h3>听音选义 / 选词 / 拼写 / 排序 / 同义替换 / 连线 / 看义</h3>
            <p>系统会综合「考试频率 × 掌握度 × 错词/混淆/多义」抽题；有混淆或多义时，今日训练会自动插一道相近词/词族题。答错 5 分钟回队列，答对按 1/3/7/14/30 天升档。</p>
          </div>
        </div>
        <div class="mix-actions">
          <button class="primary" data-action="start" data-mode="mix">开始</button>
          <button class="chip" data-action="start" data-mode="mix" data-high="1">只练高频</button>
          <details class="advanced">
            <summary>专项训练</summary>
            <div class="type-chips">
              ${['meaning', 'word', 'spelling', 'order', 'synonym', 'cloze', 'dictation', 'match'].map((mode) => `<button class="chip" data-action="start" data-mode="${mode}">${({ meaning: '选义', word: '选词', spelling: '拼写', order: '排序', synonym: '同义', cloze: '填空', dictation: '听写', match: '连线' })[mode]}</button>`).join('')}
            </div>
          </details>
        </div>
      </section>

      <section class="section-head">
        <div><span class="eyebrow small">THEME PACKS</span><h2>主题课包</h2></div>
        <span class="muted">先精讲 72 词，再用全库加权复习</span>
      </section>
      <section class="pack-grid">
        ${PACKS.map((pack) => {
          const ps = packStats(pack);
          return `
            <article class="pack-card" style="--pack:${esc(pack.color)}">
              <div class="pack-top"><span class="pack-emoji">${esc(pack.emoji)}</span><span class="pack-count">${pack.words.length} 词</span></div>
              <h3>${esc(pack.title)}</h3>
              <small>${esc(pack.subtitle)}</small>
              <div class="pack-bar"><i style="width:${Math.max(2, Math.round(ps.mastery * 100))}%"></i></div>
              <div class="pack-bottom"><span>掌握度 ${pct(ps.mastery)}</span><button class="ghost-btn small" data-action="start" data-mode="mix" data-pack="${esc(pack.id)}">练这组</button></div>
            </article>`;
        }).join('')}
      </section>

      <section class="why-grid">
        <article><span>01</span><h3>听音优先</h3><p>每道题先出声，再给选项。把“声音 → 意思”变成第一反应，而不是先看拼写。</p></article>
        <article><span>02</span><h3>错词优先</h3><p>答错 5 分钟后回队列；加权抽题会反复把薄弱词推到你面前，直到掌握度上来。</p></article>
        <article><span>03</span><h3>按需 TTS</h3><p>不预生成 2607 个音频。浏览器 speechSynthesis 按需朗读，可切声音、语速；离线也能用系统语音。</p></article>
      </section>

      <footer class="page-foot">
        <span>原型说明：72 个精讲种子 + 2607 个核心词库；配图覆盖率分析见 <code>data/cet4-listening/visual-coverage.json</code>。</span>
        <span>数据：ECDICT（MIT）· 音标与释义已清洗 · 例句为原创考试语境，不是真题原文。</span>
      </footer>`;
  }

  function typePlan(mode) {
    if (mode === 'mix') {
      return ['meaning', 'word', 'cloze', 'spelling', 'order', 'synonym', 'dictation', 'match', 'word', 'meaning', 'cloze', 'dictation', 'synonym', 'order', 'meaning'];
    }
    return Array.from({ length: 15 }, () => mode);
  }

  function buildSweepQueue(mode) {
    if (mode === 'full') {
      return ALL.slice().sort((a, b) => a.band - b.band || a.freqRank - b.freqRank).map((item) => item.id);
    }
    const queue = [];
    const quotas = { 1: 40, 2: 30, 3: 25, 4: 20, 5: 10 };
    for (const band of [1, 2, 3, 4, 5]) {
      const pool = ALL.filter((item) => item.band === band);
      queue.push(...Q.shuffle(pool, rng).slice(0, quotas[band]).map((item) => item.id));
    }
    return Q.shuffle(queue, rng);
  }

  function startSweep(mode = 'sample') {
    const queue = buildSweepQueue(mode);
    state.sweep = {
      mode,
      queue,
      index: 0,
      answers: {},
      startedAt: Date.now(),
      finishedAt: null,
      estimate: null,
      current: null
    };
    saveState();
    screen = 'sweep';
    render();
  }

  function sweepItems(sweep) {
    return sweep.queue.map((id) => INDEX.byId.get(id)).filter(Boolean);
  }

  function sweepChoose(index) {
    if (!state.sweep || state.sweep.done) return;
    const item = INDEX.byId.get(state.sweep.queue[state.sweep.index]);
    if (!item) return;
    if (!state.sweep.current || state.sweep.current.id !== item.id) {
      state.sweep.current = { id: item.id, options: Q.makeLookalikeMeanings(item, ALL, rng, 4).options };
    }
    const option = state.sweep.current.options[index];
    if (!option) return;
    if (option.correct) {
      toast(`✓ ${item.meaning}`);
      sfx('correct');
      sweepAnswer('known');
    } else {
      toast(`正确答案：${item.meaning}`);
      sfx('wrong');
      sweepAnswer('unknown');
    }
  }

  function sweepAnswer(rating) {
    if (!state.sweep || state.sweep.done) return;
    const sweep = state.sweep;
    const id = sweep.queue[sweep.index];
    if (!id) return;
    sweep.answers[id] = rating;
    SRS.seedFromSweep(state, id, rating, Date.now());
    sweep.index += 1;
    sweep.current = null;
    if (sweep.index >= sweep.queue.length) {
      sweep.done = true;
      sweep.finishedAt = Date.now();
      sweep.estimate = SRS.estimateVocabulary(sweepItems(sweep), sweep.answers, ALL);
    }
    saveState();
    render();
  }

  function renderSweep() {
    if (!state.sweep) return renderSweepIntro();
    if (state.sweep.done) return renderSweepResult();
    return renderSweepCard();
  }

  function renderSweepIntro() {
    return `
      <section class="sweep-intro">
        <div class="sweep-intro-copy">
          <span class="eyebrow"><i></i> COLD START · VOCAB CHECK</span>
          <h1>先别背，<br /><em>先测。</em></h1>
          <p class="lede">你现在到底认识多少？快速过一遍词，只判断第一反应。结果会写进复习队列：不认识的优先出现，认识的 3 天后用题目验证。</p>
          <div class="sweep-start-actions">
            <button class="primary big" data-action="sweep-start" data-mode="sample">3–5 分钟抽样快测 · 125 词</button>
            <button class="ghost" data-action="sweep-start" data-mode="full">全量过词 · 2607 词</button>
          </div>
          <div class="sweep-rules">
            <div><span>01</span><strong>只看词，不看释义</strong><p>选正确意思选“认识 / 模糊 / 不认识”，不要停下来回忆。</p></div>
            <div><span>02</span><strong>抽样按词频分层</strong><p>5 个词频带按 40/30/25/20/10 抽，高频多抽、低频少抽，避免只测到不考的词。</p></div>
            <div><span>03</span><strong>只知一部分也算“模糊”</strong><p>大概不确定、只记得其中几个意思，都选「模糊 / 部分」；“认识”只给 3 天后的验证机会。</p></div>
          </div>
        </div>
        <div class="sweep-intro-panel">
          <span class="sweep-kicker">WHY QUICK CHECK</span>
          <h2>没有基线，<br />加权抽题只能瞎猜。</h2>
          <p>先量一次，系统才知道该把哪些词推到你面前。全量过词适合想知道精确起点的人；抽样适合先跑起来。</p>
          <div class="sweep-mini-stats">
            <div><strong>125</strong><span>抽样词数</span></div>
            <div><strong>2607</strong><span>全库词数</span></div>
            <div><strong>3–5</strong><span>分钟</span></div>
          </div>
        </div>
      </section>`;
  }

  function renderSweepCard() {
    const sweep = state.sweep;
    const item = INDEX.byId.get(sweep.queue[sweep.index]);
    if (!item) return renderSweepResult();
    const progress = Math.round((sweep.index / sweep.queue.length) * 100);
    return `
      <section class="sweep-screen">
        <div class="session-head">
          <div class="session-progress"><i style="width:${progress}%"></i></div>
          <div class="session-meta">
            <span>快测 · ${String(sweep.index + 1).padStart(3, '0')} / ${String(sweep.queue.length).padStart(3, '0')}</span>
            <span>Band ${item.band}</span>
            <button class="ghost-btn small" data-action="sweep-exit">退出并保存</button>
          </div>
        </div>
        <article class="sweep-card">
          <div class="q-head">
            <span class="q-type">快速检测 · ${sweep.mode === 'full' ? '全量过词' : '分层抽样'}</span>
            <span class="q-mode">选正确意思</span>
          </div>
          <div class="sweep-word">${esc(item.word)}</div>
          <div class="sweep-phonetic">${esc(item.phonetic || '')}${item.pos ? ` · ${esc(item.pos)}` : ''}</div>
          <p class="sweep-prompt">选出正确的中文意思（选项是形近词的意思）</p>
          <div class="sweep-options">${(() => {
            if (!sweep.current || sweep.current.id !== item.id) sweep.current = { id: item.id, options: Q.makeLookalikeMeanings(item, ALL, rng, 4).options };
            return sweep.current.options.map((option, index) => `<button class="sweep-option" data-action="sweep-choose" data-index="${index}"><small>${String.fromCharCode(65 + index)}</small>${esc(option.text)}</button>`).join('');
          })()}</div>
          <div class="sweep-foot">
            <span>看词选义，答错记不认识；选项来自拼写相近的词。</span>
            <button class="ghost-btn small" data-action="play-word" data-id="${esc(item.id)}">听发音</button>
          </div>
        </article>
      </section>`;
  }

  function renderSweepResult() {
    const sweep = state.sweep;
    const estimate = sweep.estimate || SRS.estimateVocabulary(sweepItems(sweep), sweep.answers, ALL);
    const title = sweep.mode === 'full' ? '全量过词完成' : '你的起点';
    return `
      <section class="sweep-result">
        <div class="summary-hero">
          ${ringSvg(Math.min(1, estimate.estimate / Math.max(1, DATA.meta.coreCount)), '认识占比', 150)}
          <div>
            <span class="eyebrow"><i></i> VOCAB BASELINE</span>
            <h1>${title}：约 ${estimate.estimate} 词</h1>
            <p>${estimate.census ? `全量 ${estimate.sampleSize} 词已过完；认识 ${estimate.known}、模糊 ${estimate.fuzzy}、不认识 ${estimate.unknown}。` : `抽样 ${estimate.sampleSize} 词估算，95% 区间约 ±${estimate.ci} 词；认识 ${estimate.known}、模糊 ${estimate.fuzzy}、不认识 ${estimate.unknown}。`}</p>
            <div class="summary-actions">
              <button class="primary" data-action="start" data-mode="mix">开始今日练习</button>
              <button class="ghost" data-action="sweep-start" data-mode="${sweep.mode}">再测一次</button>
              <button class="ghost" data-action="nav" data-screen="home">回到今日</button>
            </div>
          </div>
        </div>
        <div class="panel sweep-band-panel">
          <div class="panel-head"><h3>分频段结果</h3><span>自评认识 + 0.5 × 模糊</span></div>
          <div class="sweep-bands">
            ${estimate.byBand.map((band) => `<div class="sweep-band-row"><span>Band ${band.band}</span><div class="bar"><i style="width:${Math.round(band.rate * 100)}%"></i></div><strong>${Math.round(band.rate * 100)}%</strong><em>${band.sample} 词样本</em></div>`).join('')}
          </div>
          <p class="panel-note">自评是主观的：认识的词可能在题里拼不出来；只知一部分的词选「模糊 / 部分」，按 0.5 计入估算并尽快复习。3 天后系统会用听音选义 / 拼写验证，真正掌握度以作答为准。</p>
        </div>
      </section>`;
  }

  function startDiagnosis() {
    const diag = SRS.diagnose(ALL, state, Date.now());
    const questions = [];
    const push = (question) => {
      if (question && questions.length < 10) questions.push(question);
    };
    for (const suggestion of diag.suggestions) {
      if (questions.length >= 10) break;
      const items = suggestion.ids.map((id) => INDEX.byId.get(id)).filter(Boolean);
      if (!items.length) continue;
      if (suggestion.kind === 'confusion') {
        push(Q.makeConfusionQuestion(items, rng));
      } else if (suggestion.kind === 'partial') {
        push(Q.makeMeaningQuestion(items[0], ALL, rng));
      } else if (suggestion.kind === 'spelling') {
        push(Q.makeSpellingQuestion(items[0], rng));
      } else {
        push(questions.length % 2 ? Q.makeWordQuestion(items[0], ALL, rng) : Q.makeMeaningQuestion(items[0], ALL, rng));
      }
    }
    if (questions.length < 10) {
      const fill = SRS.selectWords(ALL, state, Date.now(), 10, rng);
      const types = ['meaning', 'cloze', 'spelling', 'dictation', 'synonym', 'word'];
      let index = 0;
      while (questions.length < 10 && fill.length) {
        const item = fill[index % fill.length];
        const type = types[index % types.length];
        push(Q.buildQuestion(type, item, ALL, rng) || Q.makeMeaningQuestion(item, ALL, rng));
        index += 1;
      }
    }
    if (!questions.length) {
      toast('还没有足够的作答记录，先做一组混合训练。');
      startSession('mix');
      return;
    }
    session = {
      mode: 'diagnosis',
      packId: null,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function startFamilyDrill(familyId) {
    const family = FAMILIES.find((entry) => entry.id === familyId);
    if (!family) return;
    const questions = [];
    for (let i = 0; i < 6; i += 1) {
      const question = Q.makeFamilyQuestion(family, rng);
      if (!question) break;
      const core = INDEX.byId.get(question.item.word) || INDEX.byId.get(family.base) || INDEX.byId.get(family.members[0].word);
      if (!core) break;
      question.item = core;
      questions.push(question);
    }
    if (!questions.length) {
      toast('这个词族暂时没有可出的题。');
      return;
    }
    session = {
      mode: 'family',
      packId: null,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function withSamplingBoost(items) {
    const confusion = new Map();
    const entries = Object.entries((state.diagnosis && state.diagnosis.confusions) || {});
    for (const [pair, value] of entries) {
      const [a, b] = pair.split('|');
      confusion.set(a, (confusion.get(a) || 0) + value.count);
      confusion.set(b, (confusion.get(b) || 0) + value.count);
    }
    return items.map((item) => {
      const ws = SRS.wordState(state, item.id);
      const mistakes = Array.isArray(ws.mistakes) ? ws.mistakes.length : 0;
      const partial = ws.selfRating === 'fuzzy' ? 1 : 0;
      const confused = confusion.get(item.id) || 0;
      const boost = 1 + Math.min(1.5, confused * 0.25 + mistakes * 0.08 + partial * 0.2);
      return { ...item, sampleBoost: boost };
    });
  }

  function addAdaptiveMixQuestions(questions, mode) {
    if (mode !== 'mix') return;
    const diag = SRS.diagnose(ALL, state, Date.now());
    const insert = (question) => {
      if (!question || questions.length >= 18) return;
      const at = Math.min(questions.length, 1 + Math.floor(rng() * 4));
      questions.splice(at, 0, question);
    };
    if (diag.confusions.length) {
      const { a, b } = diag.confusions[0];
      const group = CONTRAST_GROUPS.find((entry) => {
        const words = new Set((entry.words || []).map((word) => word.word));
        return words.has(a.word) && words.has(b.word);
      });
      const question = group ? Q.makeContrastQuestion(group, rng) : Q.makeConfusionQuestion([a, b], rng);
      if (question) {
        question.item = INDEX.byId.get(question.itemWord) || a;
        insert(question);
      }
    }
    if (SONG_CANDIDATES.length) {
      const candidate = SONG_CANDIDATES[Math.floor(rng() * SONG_CANDIDATES.length)];
      const question = Q.makeSongQuestion(candidate, ALL, rng);
      if (question) insert(question);
    }
    if (diag.partial.length) {
      const family = FAMILY_BY_WORD.get(diag.partial[0].item.word.toLowerCase());
      if (family) {
        const question = Q.makeFamilyQuestion(family, rng);
        if (question) {
          question.item = INDEX.byId.get(question.itemWord || question.item.word) || diag.partial[0].item;
          insert(question);
        }
      }
    }
  }

  function startLookalikeDrill() {
    const questions = Q.shuffle(ALL, rng).slice(0, 40).map((item) => Q.makeLookalikeQuestion(item, ALL, rng)).slice(0, 10);
    if (!questions.length) return;
    session = { mode: 'lookalike', packId: null, questions, index: 0, correct: 0, answered: 0, wrongWords: new Map(), done: false, startedAt: Date.now(), snapshots: [], current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null } };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function startFormDrill() {
    const families = FAMILIES.filter((family) => family.formExample);
    const questions = Q.shuffle(families, rng).slice(0, 10).map((family) => {
      const question = Q.makeWordFormQuestion(family, rng);
      if (!question) return null;
      const item = INDEX.byId.get(question.itemWord) || INDEX.byId.get(family.base) || INDEX.byId.get(family.members[0].word);
      if (!item) return null;
      question.item = item;
      return question;
    }).filter(Boolean);
    if (!questions.length) { toast('暂时没有词形题。'); return; }
    session = { mode: 'form', packId: null, questions, index: 0, correct: 0, answered: 0, wrongWords: new Map(), done: false, startedAt: Date.now(), snapshots: [], current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null } };
    screen = 'session';
    render();
  }

  function startSongQuiz() {
    if (!SONG_CANDIDATES.length) {
      toast('还没有带歌词片段的歌曲。');
      return;
    }
    const questions = Q.shuffle(SONG_CANDIDATES, rng).slice(0, 10).map((candidate) => Q.makeSongQuestion(candidate, ALL, rng)).filter(Boolean);
    if (!questions.length) {
      toast('暂时没有可出的歌词题。');
      return;
    }
    session = {
      mode: 'song',
      packId: null,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      snapshots: [],
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
  }

  function startContrastMatch(options = {}) {
    const groups = Q.shuffle(CONTRAST_GROUPS.filter((group) => group.coreCount >= 2), rng);
    const board = Q.makeContrastMatchBoard(groups, rng, 5);
    if (!board) { toast('暂时没有可配对的相近词。'); return; }
    matchBoard = { ...board, matched: new Set(), selectedWord: null, wrong: 0, startedAt: Date.now(), done: false, today: false, custom: Boolean(options.custom) };
    screen = 'matching';
    render();
  }

  function contrastMatchWord(id) {
    if (!matchBoard || matchBoard.done) return;
    const pair = matchBoard.pairs.find((entry) => entry.id === id);
    if (pair) speak(pair.item.word);
    matchBoard.selectedWord = matchBoard.selectedWord === id ? null : id;
    render();
  }

  function contrastMatchDefinition(id) {
    if (!matchBoard || matchBoard.done) return;
    if (!matchBoard.selectedWord) { toast('先点左边一个词。'); return; }
    if (id !== matchBoard.selectedWord) {
      matchBoard.wrong += 1;
      sfx('wrong');
      toast('这个词义不对应，再试一次');
      render();
      return;
    }
    const pair = matchBoard.pairs.find((entry) => entry.id === id);
    matchBoard.matched.add(id);
    if (pair && pair.itemId) SRS.review(state, pair.itemId, true, { type: 'match' });
    saveState();
    sfx('correct');
    matchBoard.selectedWord = null;
    if (matchBoard.matched.size === matchBoard.pairs.length) {
      matchBoard.done = true;
      burstConfetti(16);
    }
    render();
  }

  function renderContrastMatch() {
    const board = matchBoard;
    if (board.done) {
      const seconds = Math.max(1, Math.round((Date.now() - board.startedAt) / 1000));
      return `<section class="matching-screen">
        <div class="quick-top"><span class="eyebrow small">CONTRAST MATCH</span><button class="ghost-btn small" data-action="matching-exit">回首页</button></div>
        <div class="quick-summary"><span class="eyebrow small">相近词 · 词义配对</span><h2>全部配上了</h2><p>${board.pairs.length} 组，错 ${board.wrong} 次，用时 ${seconds} 秒；每个核心词记一次复习。</p><div class="field-row">${board.custom ? '<button class="primary" data-action="custom-next">继续自定义题</button>' : '<button class="primary" data-action="start-contrast-match">再来一局</button>'}<button class="ghost" data-action="matching-exit">回首页</button></div></div>
      </section>`;
    }
    return `<section class="matching-screen">
      <div class="quick-top"><span class="eyebrow small">CONTRAST MATCH · 相近词</span><span class="muted">${board.matched.size} / ${board.pairs.length} 组</span><button class="ghost-btn small" data-action="matching-exit">退出</button></div>
      <p class="matching-hint">先点英文词，再点它对应的“用法区别”；相近词靠区别配对，不靠位置。</p>
      <div class="contrast-match-board">
        <div class="double-column"><span class="double-head">英文词</span>${board.words.map((pair) => `<button class="match-card ${board.matched.has(pair.id) ? 'matched' : ''} ${board.selectedWord === pair.id ? 'selected' : ''}" data-action="contrast-match-word" data-id="${esc(pair.id)}" ${board.matched.has(pair.id) ? 'disabled' : ''}><strong>${esc(pair.word)}</strong><span>${esc(pair.group || '')}</span></button>`).join('')}</div>
        <div class="double-column"><span class="double-head">用法区别</span>${board.definitions.map((pair) => `<button class="match-card ${board.matched.has(pair.id) ? 'matched' : ''}" data-action="contrast-match-def" data-id="${esc(pair.id)}" ${board.matched.has(pair.id) ? 'disabled' : ''}><strong>${esc(pair.definition)}</strong></button>`).join('')}</div>
      </div>
      <p class="matching-note">错 ${board.wrong} 次 · 点错会保留选择，再试另一个</p>
    </section>`;
  }

  function startToday(heavy = false) {
    todayRun = { stage: 1, heavy, startedAt: Date.now(), stages: [], correct: 0, answered: 0 };
    const modes = ['en-zh', 'audio-en', 'audio-zh', 'double'];
    const index = new Date().getDate() % modes.length;
    startMatching(modes[index], { today: true, heavy });
  }

  function todayMixedQuestions(count) {
    const items = SRS.selectWords(ALL, state, Date.now(), count + 6, rng);
    const types = ['meaning', 'word', 'spelling', 'order', 'synonym'];
    const questions = [];
    let index = 0;
    while (questions.length < count && items.length) {
      const item = items[index % items.length];
      const type = types[index % types.length];
      const question = Q.buildQuestion(type, item, ALL, rng) || Q.makeMeaningQuestion(item, ALL, rng);
      questions.push(question);
      index += 1;
      if (index > count * 3) break;
    }
    return questions;
  }

  function todaySongQuestions(count) {
    const questions = Q.shuffle(SONG_CANDIDATES, rng).slice(0, count).map((candidate) => Q.makeSongQuestion(candidate, ALL, rng)).filter(Boolean);
    if (questions.length < count) questions.push(...todayMixedQuestions(count - questions.length));
    return questions.slice(0, count);
  }

  function todayReviewQuestions(count) {
    const diag = SRS.diagnose(ALL, state, Date.now());
    const picked = [];
    const seen = new Set();
    const add = (item) => {
      if (!item || seen.has(item.id) || picked.length >= count) return;
      seen.add(item.id); picked.push(item);
    };
    for (const suggestion of diag.suggestions) {
      for (const id of suggestion.ids) add(INDEX.byId.get(id));
      if (picked.length >= count) break;
    }
    if (picked.length < count) for (const item of SRS.selectWords(ALL, state, Date.now(), count * 2, rng)) add(item);
    return picked.map((item, index) => Q.buildQuestion(['meaning', 'word', 'spelling'][index % 3], item, ALL, rng) || Q.makeMeaningQuestion(item, ALL, rng));
  }

  function startTodayStage(stage) {
    if (!todayRun) return;
    const heavy = Boolean(todayRun.heavy);
    let questions = [];
    if (stage === 2) questions = todayMixedQuestions(heavy ? 10 : 5);
    else if (stage === 3) questions = todaySongQuestions(heavy ? 10 : 5);
    else if (stage === 4) questions = todayReviewQuestions(heavy ? 6 : 3);
    if (!questions.length) {
      if (stage < 4) startTodayStage(stage + 1);
      else {
        screen = 'today-done';
        render();
      }
      return;
    }
    session = {
      mode: `today${stage}`,
      todayStage: stage,
      packId: null,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      snapshots: [],
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function finishTodayStage() {
    if (!todayRun || !session) return;
    todayRun.stages.push({ stage: session.todayStage, total: session.questions.length, correct: session.correct, answered: session.answered });
    todayRun.correct += session.correct;
    todayRun.answered += session.answered;
    const stage = session.todayStage;
    if (stage >= 4) {
      screen = 'today-done';
      render();
    } else {
      startTodayStage(stage + 1);
    }
  }

  function renderTodayDone() {
    const run = todayRun || { stages: [], correct: 0, answered: 0 };
    const total = run.stages.reduce((sum, stage) => sum + stage.total, 0);
    const accuracy = run.answered ? Math.round((run.correct / run.answered) * 100) : 0;
    const names = { 1: '配对热身', 2: '混合题', 3: '歌词填空', 4: '错题回顾' };
    return `<section class="section-head"><div><span class="eyebrow small">TODAY COMPLETE</span><h2>今日闯关完成</h2></div><span class="muted">${total} 题 · ${accuracy}%</span></section>
      <div class="today-done-card">
        <div class="today-done-stats"><div><strong>${total}</strong><span>总题数</span></div><div><strong>${run.correct}</strong><span>答对</span></div><div><strong>${accuracy}%</strong><span>正确率</span></div></div>
        <div class="today-stage-list">${[1,2,3,4].map((stage) => { const item = run.stages.find((entry) => entry.stage === stage); return `<div><span>第 ${stage} 关</span><strong>${names[stage]}</strong><em>${item ? `${item.correct}/${item.total}` : '—'}</em></div>`; }).join('')}</div>
        <div class="field-row"><button class="primary" data-action="today-again">再来一轮</button><button class="ghost" data-action="today-home">回首页</button></div>
      </div>`;
  }

  function startMatching(mode = 'en-zh', options = {}) {
    const pool = SRS.selectWords(ALL, state, Date.now(), 12, rng);
    const count = options.heavy ? (mode === 'double' ? 8 : 8) : (mode === 'double' ? 5 : 6);
    const board = mode === 'double' ? Q.makeDoubleMatchBoard(pool, rng, count) : Q.makeMatchBoard(pool, mode, rng, count);
    if (!board) return;
    matchBoard = { ...board, matched: new Set(), matchedMeaning: new Set(), matchedSound: new Set(), reviewed: new Set(), selectedWord: null, wrong: 0, startedAt: Date.now(), done: false, selectedLeft: null, today: Boolean(options.today), custom: Boolean(options.custom) };
    screen = 'matching';
    render();
  }

  function matchDoubleWord(pairId) {
    if (!matchBoard || matchBoard.done) return;
    const pair = matchBoard.pairs.find((entry) => entry.id === pairId);
    if (pair) speak(pair.item.word);
    matchBoard.selectedWord = matchBoard.selectedWord === pairId ? null : pairId;
    render();
  }

  function matchDoubleTarget(kind, pairId) {
    if (!matchBoard || matchBoard.done) return;
    const selected = matchBoard.selectedWord;
    if (!selected) { toast('先点左边一个英文词。'); return; }
    const pair = matchBoard.pairs.find((entry) => entry.id === pairId);
    if (!pair) return;
    if (pairId !== selected) {
      matchBoard.wrong += 1;
      sfx('wrong');
      toast('不是这个词，再试一次');
      render();
      return;
    }
    if (kind === 'sound') speak(pair.item.word);
    const set = kind === 'meaning' ? matchBoard.matchedMeaning : matchBoard.matchedSound;
    set.add(pairId);
    sfx('correct');
    if (matchBoard.matchedMeaning.has(pairId) && matchBoard.matchedSound.has(pairId) && !matchBoard.reviewed.has(pairId)) {
      matchBoard.reviewed.add(pairId);
      SRS.review(state, pair.item.id, true, { type: 'match' });
      saveState();
    }
    matchBoard.selectedWord = null;
    const done = matchBoard.pairs.every((entry) => matchBoard.matchedMeaning.has(entry.id) && matchBoard.matchedSound.has(entry.id));
    if (done) { matchBoard.done = true; burstConfetti(18); }
    render();
  }

  function renderDoubleMatching() {
    const board = matchBoard;
    if (board.done) {
      const seconds = Math.max(1, Math.round((Date.now() - board.startedAt) / 1000));
      return `<section class="matching-screen">
        <div class="quick-top"><span class="eyebrow small">MATCHING COMPLETE</span><button class="ghost-btn small" data-action="matching-exit">回首页</button></div>
        <div class="quick-summary"><span class="eyebrow small">英文 + 读音 + 中文</span><h2>双连线完成</h2><p>${board.pairs.length} 个词，每个都连了读音和意思；错 ${board.wrong} 次，用时 ${seconds} 秒。</p><div class="field-row">${board.today ? '<button class="primary" data-action="today-next">进入第 2 关：混合题</button>' : board.custom ? '<button class="primary" data-action="custom-next">继续自定义题</button>' : '<button class="primary" data-action="matching-again" data-mode="double">再来一局</button>'}<button class="ghost" data-action="matching-exit">回首页</button></div></div>
      </section>`;
    }
    const doneCount = board.pairs.filter((pair) => board.matchedMeaning.has(pair.id) && board.matchedSound.has(pair.id)).length;
    return `<section class="matching-screen">
      <div class="quick-top"><span class="eyebrow small">DOUBLE MATCH · 英文 + 读音 + 中文</span><span class="muted">${doneCount} / ${board.pairs.length} 个词</span><button class="ghost-btn small" data-action="matching-exit">退出</button></div>
      <p class="matching-hint">先点英文，再点它的读音或中文；每个词要连两次（读音 + 意思）。</p>
      <div class="double-board">
        <div class="double-column"><span class="double-head">英文</span>${board.words.map((pair) => {
          const both = board.matchedMeaning.has(pair.id) && board.matchedSound.has(pair.id);
          return `<button class="match-card ${both ? 'matched' : ''} ${board.selectedWord === pair.id ? 'selected' : ''}" data-action="double-word" data-id="${esc(pair.id)}" ${both ? 'disabled' : ''}><strong>${esc(pair.word)}</strong><span>${both ? '✓ 读音 ✓ 意思' : `${board.matchedSound.has(pair.id) ? '✓ 读音' : ''}${board.matchedMeaning.has(pair.id) ? ' ✓ 意思' : ''}`}</span></button>`;
        }).join('')}</div>
        <div class="double-column"><span class="double-head">读音</span>${board.sounds.map((pair) => `<button class="match-card ${board.matchedSound.has(pair.id) ? 'matched' : ''}" data-action="double-target" data-kind="sound" data-id="${esc(pair.id)}" ${board.matchedSound.has(pair.id) ? 'disabled' : ''}><strong>🔊 ${esc(pair.phonetic || '听发音')}</strong><span>点击听并连接</span></button>`).join('')}</div>
        <div class="double-column"><span class="double-head">中文</span>${board.meanings.map((pair) => `<button class="match-card ${board.matchedMeaning.has(pair.id) ? 'matched' : ''}" data-action="double-target" data-kind="meaning" data-id="${esc(pair.id)}" ${board.matchedMeaning.has(pair.id) ? 'disabled' : ''}><strong>${esc(pair.meaning)}</strong><span>${esc(pair.pos || '')}</span></button>`).join('')}</div>
      </div>
      <p class="matching-note">错 ${board.wrong} 次 · 两边都连上词才变灰</p>
    </section>`;
  }

  function matchLeft(pairId) {
    if (!matchBoard || matchBoard.done) return;
    const card = matchBoard.left.find((entry) => entry.pairId === pairId);
    if (!card || matchBoard.matched.has(pairId)) return;
    matchBoard.selectedLeft = pairId;
    speak(card.pair.item.word);
    render();
  }

  function matchRight(pairId) {
    if (!matchBoard || matchBoard.done || !matchBoard.selectedLeft) return;
    if (matchBoard.matched.has(pairId)) return;
    const rightCard = matchBoard.right.find((entry) => entry.pairId === pairId);
    if (rightCard) speak(rightCard.pair.item.word);
    const leftId = matchBoard.selectedLeft;
    if (leftId === pairId) {
      const pair = matchBoard.pairs.find((entry) => entry.id === pairId);
      matchBoard.matched.add(pairId);
      matchBoard.selectedLeft = null;
      SRS.review(state, pair.item.id, true, { type: 'match' });
      saveState();
      sfx('correct');
      if (matchBoard.matched.size === matchBoard.pairs.length) {
        matchBoard.done = true;
        burstConfetti(18);
      }
      render();
    } else {
      matchBoard.wrong += 1;
      sfx('wrong');
      toast('不对，再试一次');
      render();
    }
  }

  function exitMatching() {
    matchBoard = null;
    navTo('home');
  }

  function renderMatching() {
    if (!matchBoard) return '';
    if (matchBoard.mode === 'double') return renderDoubleMatching();
    if (matchBoard.mode === 'contrast-match') return renderContrastMatch();
    const board = matchBoard;
    const modeLabel = { 'en-zh': '英文 ↔ 中文', 'audio-en': '语音 ↔ 英文', 'audio-zh': '语音 ↔ 中文', double: '英文 + 读音 + 中文' }[board.mode] || '连连看';
    if (board.done) {
      const seconds = Math.max(1, Math.round((Date.now() - board.startedAt) / 1000));
      return `<section class="matching-screen">
        <div class="quick-top"><span class="eyebrow small">MATCHING COMPLETE</span><button class="ghost-btn small" data-action="matching-exit">回首页</button></div>
        <div class="quick-summary">
          <span class="eyebrow small">${esc(modeLabel)}</span>
          <h2>全部连上了</h2>
          <p>${board.pairs.length} 组，错了 ${board.wrong} 次，用时 ${seconds} 秒；每个词都已记一次复习。</p>
          <div class="field-row">${board.today ? '<button class="primary" data-action="today-next">进入第 2 关：混合题</button>' : board.custom ? '<button class="primary" data-action="custom-next">继续自定义题</button>' : `<button class="primary" data-action="matching-again" data-mode="${esc(board.mode)}">再来一局</button>`}<button class="ghost" data-action="matching-exit">回首页</button></div>
        </div>
      </section>`;
    }
    return `<section class="matching-screen">
      <div class="quick-top"><span class="eyebrow small">${board.today ? '今日测验 · 第 1 关' : 'MATCHING'} · ${esc(modeLabel)}</span><span class="muted">${board.matched.size} / ${board.pairs.length} 组</span><button class="ghost-btn small" data-action="matching-exit">退出</button></div>
      <div class="session-progress"><i style="width:${(board.matched.size / board.pairs.length) * 100}%"></i></div>
      <p class="matching-hint">先点左边一个，再点右边对应的；语音题会先读出来。连错不扣分，会重来。</p>
      <div class="matching-board">
        <div class="match-column">${board.left.map((card) => {
          const pair = board.pairs.find((entry) => entry.id === card.pairId);
          const done = board.matched.has(card.pairId);
          return `<button class="match-card ${done ? 'matched' : ''} ${board.selectedLeft === card.pairId ? 'selected' : ''}" data-action="match-left" data-id="${esc(card.pairId)}" ${done ? 'disabled' : ''}>
            <small>${card.kind === 'audio' ? '🔊 语音' : '英文'}</small>
            <strong>${card.kind === 'audio' ? '听发音' : esc(pair.word)}</strong>
            ${card.kind === 'audio' ? '<span>点击播放并选中</span>' : `<span>${esc(pair.pos || '')}</span>`}
          </button>`;
        }).join('')}</div>
        <div class="match-column">${board.right.map((card) => {
          const pair = board.pairs.find((entry) => entry.id === card.pairId);
          const done = board.matched.has(card.pairId);
          return `<button class="match-card ${done ? 'matched' : ''}" data-action="match-right" data-id="${esc(card.pairId)}" ${done ? 'disabled' : ''}>
            <small>${card.kind === 'word' ? '英文' : '中文'}</small>
            <strong>${esc(card.kind === 'word' ? pair.word : pair.meaning)}</strong>
            ${card.kind === 'word' ? `<span>${esc(pair.pos || '')}</span>` : ''}
          </button>`;
        }).join('')}</div>
      </div>
      <p class="matching-note">错了 ${board.wrong} 次 · 连对后词会从两边消失</p>
    </section>`;
  }

  function startQuick() {
    quick = {
      ids: ALL.map((item) => item.id),
      index: 0,
      counts: { known: 0, fuzzy: 0, unknown: 0 },
      showMeaning: false,
      startedAt: Date.now(),
      done: false
    };
    screen = 'quick';
    render();
  }

  function quickRate(value) {
    if (!quick || quick.done) return;
    const item = INDEX.byId.get(quick.ids[quick.index]);
    if (!item) return;
    SRS.seedFromSweep(state, item.id, value);
    quick.counts[value] += 1;
    quick.index += 1;
    quick.showMeaning = false;
    if (quick.index >= quick.ids.length) quick.done = true;
    saveState();
    sfx(value === 'known' ? 'correct' : 'tick');
    render();
  }

  function quickExit() {
    quick = null;
    screen = 'quick';
    render();
  }

  function renderCustomTest() {
    const types = [
      ['meaning', '听音选义'], ['word', '听音选词'], ['spelling', '拼写'], ['order', '句子排序'],
      ['synonym', '同义替换'], ['cloze', '选词填空'], ['dictation', '听写句子'], ['form', '词形填空'], ['lookalike', '形近词选义'], ['song', '歌词填空']
    ];
    const warmups = [['none', '不热身'], ['en-zh', '英文 ↔ 中文'], ['audio-en', '语音 ↔ 英文'], ['audio-zh', '语音 ↔ 中文'], ['double', '双连线：英文+读音+中文'], ['contrast-match', '相近词配对']];
    return `<section class="section-head"><div><span class="eyebrow small">CUSTOM TEST</span><h2>自定义测验</h2></div><span class="muted">选题型 / 题量 / 热身，一次配好</span></section>
      <div class="custom-panel">
        <div class="panel-head"><h3>题型</h3><span>至少选一种</span></div>
        <div class="custom-types">${types.map(([id, label]) => `<label><input type="checkbox" class="custom-type" value="${id}" ${customConfig.types.includes(id) ? 'checked' : ''} /> ${label}</label>`).join('')}</div>
        <div class="custom-row"><label>题量<select id="custom-count">${[5, 10, 15, 20, 30, 50, 100].map((n) => `<option value="${n}" ${customConfig.count === n ? 'selected' : ''}>${n} 题</option>`).join('')}</select></label><label>热身<select id="custom-warmup">${warmups.map(([id, label]) => `<option value="${id}" ${customConfig.warmup === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div>
        <div class="field-row"><button class="primary" data-action="custom-start">开始自定义测验</button><button class="ghost" data-action="nav" data-screen="quick">回速测</button></div>
      </div>`;
  }

  function readCustomConfig() {
    const selected = [...document.querySelectorAll('.custom-type:checked')].map((input) => input.value);
    const count = Number(document.getElementById('custom-count')?.value || 10);
    const warmup = document.getElementById('custom-warmup')?.value || 'none';
    return { types: selected, count: Math.max(1, Math.min(100, count)), warmup };
  }

  function startCustomSession() {
    if (!customRun) return;
    const config = customRun.config;
    const typeList = config.types.length ? config.types : ['meaning'];
    const pool = SRS.selectWords(ALL, state, Date.now(), config.count * 3, rng);
    const questions = [];
    let index = 0;
    while (questions.length < config.count && pool.length) {
      const item = pool[index % pool.length];
      const type = typeList[index % typeList.length];
      let question = null;
      if (type === 'lookalike') {
        question = Q.makeLookalikeQuestion(item, ALL, rng);
      } else if (type === 'form') {
        const family = FAMILIES[index % Math.max(1, FAMILIES.length)];
        question = Q.makeWordFormQuestion(family, rng);
        if (question) {
          const core = INDEX.byId.get(question.itemWord) || INDEX.byId.get(family.base) || INDEX.byId.get(family.members[0].word);
          question.item = core;
        }
      } else if (type === 'song') {
        const candidate = SONG_CANDIDATES.length ? SONG_CANDIDATES[Math.floor(rng() * SONG_CANDIDATES.length)] : null;
        question = candidate ? Q.makeSongQuestion(candidate, ALL, rng) : null;
      } else {
        question = Q.buildQuestion(type, item, ALL, rng);
      }
      if (!question) question = Q.makeMeaningQuestion(item, ALL, rng);
      questions.push(question);
      index += 1;
      if (index > config.count * 6) break;
    }
    session = { mode: 'custom', packId: null, questions, index: 0, correct: 0, answered: 0, wrongWords: new Map(), done: false, startedAt: Date.now(), snapshots: [], current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null } };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function startCustomTest() {
    const config = readCustomConfig();
    if (!config.types.length) { toast('至少选一种题型。'); return; }
    customRun = { config };
    if (config.warmup && config.warmup !== 'none') {
      if (config.warmup === 'contrast-match') startContrastMatch({ custom: true });
      else startMatching(config.warmup, { custom: true });
      return;
    }
    startCustomSession();
  }

  function makeSingleQuestion(type) {
    if (type === 'form') {
      const families = FAMILIES.filter((family) => family.formExample);
      if (!families.length) return null;
      const family = families[Math.floor(rng() * families.length)];
      const question = Q.makeWordFormQuestion(family, rng);
      if (question) question.item = INDEX.byId.get(question.itemWord) || INDEX.byId.get(family.base) || INDEX.byId.get(family.members[0].word);
      return question;
    }
    if (type === 'lookalike') {
      const item = ALL[Math.floor(rng() * ALL.length)];
      return item ? Q.makeLookalikeQuestion(item, ALL, rng) : null;
    }
    if (type === 'song') {
      const candidate = SONG_CANDIDATES.length ? SONG_CANDIDATES[Math.floor(rng() * SONG_CANDIDATES.length)] : null;
      return candidate ? Q.makeSongQuestion(candidate, ALL, rng) : null;
    }
    const pool = withSamplingBoost(SRS.selectWords(ALL, state, Date.now(), 30, rng));
    for (const item of pool) {
      const question = Q.buildQuestion(type, item, ALL, rng);
      if (question) return question;
    }
    return null;
  }

  function startSingle(type, endless = false) {
    const questions = [];
    for (let i = 0; i < 20; i += 1) {
      const question = makeSingleQuestion(type);
      if (question) questions.push(question);
    }
    if (!questions.length) { toast('这个题型暂时抽不到题，换一个试试。'); return; }
    session = { mode: 'single', packId: null, questions, index: 0, correct: 0, answered: 0, wrongWords: new Map(), done: false, startedAt: Date.now(), snapshots: [], endless, factory: type, current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null } };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function renderQuickHub() {
    const singles = [['meaning', '听音选义'], ['word', '听音选词'], ['spelling', '拼写'], ['order', '句子排序'], ['synonym', '同义替换'], ['cloze', '选词填空'], ['dictation', '听写句子'], ['lookalike', '形近选义'], ['form', '词形填空'], ['song', '歌词填空']];
    return `<section class="section-head">
      <div><span class="eyebrow small">TEST LAB</span><h2>速测</h2></div>
      <span class="muted">先选一个单项，或往下折叠区配组合</span>
    </section>
    <div class="test-hub">
      <article class="test-card"><span>01 · 抽样</span><h3>快测词汇量</h3><p>125 词分层抽样，看词选义，估算词汇量并初始化 SRS；3–5 分钟。</p><button class="primary" data-action="sweep-start" data-mode="sample">开始 125 词</button></article>
      <article class="test-card"><span>02 · 全量</span><h3>速认 2607</h3><p>一张卡一个词，认识/模糊/不认识；10–20 分钟扫完，写入 SRS。</p><button class="primary" data-action="quick-start">开始 2607</button></article>
      <article class="test-card test-card-wide"><span>03 · 单项</span><h3>只练一种题型</h3><p>点哪个练哪个；默认无尽，随时退出，答过的都记 SRS。</p><label class="endless-toggle"><input id="single-endless" type="checkbox" checked /> 无尽模式（不勾就是 10 题）</label><div class="single-grid">${singles.map(([id, label]) => `<button class="ghost" data-action="single-test" data-type="${id}">${label}</button>`).join('')}</div></article>
    </div>
    <details class="fold-card">
      <summary>更多：连线 / 相近词 / 自定义 / 歌曲</summary>
      <div class="test-hub">
        <article class="test-card test-card-wide"><span>04 · 连线</span><h3>三种连连看 + 双连线</h3><p>英文↔中文、语音↔英文、语音↔中文，6 组一局。</p><div class="matching-strip"><button class="ghost" data-action="start-matching" data-mode="en-zh">英文 ↔ 中文</button><button class="ghost" data-action="start-matching" data-mode="audio-en">语音 ↔ 英文</button><button class="ghost" data-action="start-matching" data-mode="audio-zh">语音 ↔ 中文</button><button class="ghost" data-action="start-matching" data-mode="double">双连线</button><button class="ghost" data-action="start-contrast-match">相近词配对</button></div></article>
        <article class="test-card test-card-wide"><span>05 · 形近</span><h3>形近词选义</h3><p>看单词选意思，选项都是拼写相近的词，专治 adapt / adopt / adept。</p><button class="primary" data-action="start-lookalike-drill">开始 10 题</button></article>
        <article class="test-card test-card-wide"><span>06 · 词形</span><h3>词形填空</h3><p>看句子判断该用哪个形式：ability / able / enable / disable 这种。</p><button class="primary" data-action="start-form-drill">开始 10 题</button></article>
        <article class="test-card test-card-wide"><span>07 · 自定义</span><h3>自己配一套</h3><p>选题型、题量、热身连线；歌词/听写/填空/连线都能组合。</p><button class="primary" data-action="open-custom">打开自定义测验</button></article>
        <article class="test-card test-card-wide"><span>08 · 歌曲</span><h3>歌词填空</h3><p>从你歌单里挑 10 行歌词，把命中的四级词挖空；做完记 SRS。</p><button class="primary" data-action="song-quiz">开始 10 题</button></article>
      </div>
    </details>`;
  }

  function renderQuick() {
    if (!quick) return renderQuickHub();
    if (quick.done) {
      const minutes = Math.max(1, Math.round((Date.now() - quick.startedAt) / 60000));
      return `<section class="quick-screen">
        <div class="quick-top"><span class="eyebrow small">QUICK RECOGNITION</span><button class="ghost-btn small" data-action="quick-exit">回首页</button></div>
        <div class="quick-summary">
          <span class="eyebrow small">SCAN COMPLETE</span>
          <h2>${quick.ids.length} 个词扫完了</h2>
          <p>用时约 ${minutes} 分钟；结果已经写入 SRS 初始掌握度，会直接影响后续加权抽题。</p>
          <div class="quick-stats">
            <div><strong>${quick.counts.known}</strong><span>认识</span></div>
            <div><strong>${quick.counts.fuzzy}</strong><span>模糊</span></div>
            <div><strong>${quick.counts.unknown}</strong><span>不认识</span></div>
          </div>
          <div class="field-row"><button class="primary" data-action="start" data-mode="review">开始复习</button><button class="ghost" data-action="quick-exit">回首页</button></div>
        </div>
      </section>`;
    }
    const item = INDEX.byId.get(quick.ids[quick.index]);
    if (!item) return '';
    const progress = ((quick.index) / quick.ids.length) * 100;
    return `<section class="quick-screen">
      <div class="quick-top"><span class="eyebrow small">QUICK RECOGNITION</span><span class="muted">${quick.index + 1} / ${quick.ids.length}</span><button class="ghost-btn small" data-action="quick-exit">退出</button></div>
      <div class="session-progress"><i style="width:${progress}%"></i></div>
      <article class="quick-card enter">
        <span class="quick-index">${String(quick.index + 1).padStart(4, '0')}</span>
        <h2 class="quick-word">${esc(item.word)}</h2>
        <p class="quick-phonetic">${esc(item.phonetic || '')}${item.pos ? ` · ${esc(item.pos)}` : ''}</p>
        ${quick.showMeaning ? `<p class="quick-meaning">${esc(item.meaning)}</p><button class="ghost-btn small" data-action="quick-reveal">收起释义</button>` : `<button class="ghost-btn small" data-action="quick-reveal">看义（空格）</button>`}
      </article>
      <div class="quick-actions">
        <button class="quick-btn known" data-action="quick-rate" data-value="known"><strong>认识</strong><small>1</small></button>
        <button class="quick-btn fuzzy" data-action="quick-rate" data-value="fuzzy"><strong>模糊</strong><small>2</small></button>
        <button class="quick-btn unknown" data-action="quick-rate" data-value="unknown"><strong>不认识</strong><small>3</small></button>
      </div>
      <p class="quick-note">一张卡一个词，选正确意思按 1/2/3；不认识会立刻进复习，模糊明天进队列。结果只存本机。</p>
    </section>`;
  }

  function startSession(mode = 'mix', packId = null, options = {}) {
    let pool = packId ? PACKS.find((pack) => pack.id === packId).words : ALL;
    if (options.highOnly) pool = pool.filter((item) => item.examPriority >= 0.75);
    pool = withSamplingBoost(pool);
    if (!pool.length) {
      toast('高频模式没有可用词，先关闭高频筛选。');
      return;
    }
    const isMatch = mode === 'match';
    const target = isMatch ? Math.min(6, Math.max(2, Math.floor(pool.length / 4))) : Math.min(15, Math.max(4, pool.length));
    const needed = isMatch ? target * 4 : Math.min(pool.length, target + 4);
    let selected;
    if (mode === 'review' || packId) {
      selected = SRS.selectWords(pool, state, Date.now(), needed, rng);
    } else {
      const seedPool = pool.filter((item) => item.seed);
      const seedSelected = SRS.selectWords(seedPool, state, Date.now(), Math.min(needed, seedPool.length), rng);
      const rest = SRS.selectWords(pool, state, Date.now(), needed + 8, rng);
      const merged = [];
      for (const item of seedSelected.concat(rest)) {
        if (!merged.some((entry) => entry.id === item.id)) merged.push(item);
        if (merged.length >= needed) break;
      }
      selected = merged;
    }
    const ordered = selected;
    const questions = [];
    let index = 0;
    const plan = typePlan(mode);
    for (const type of plan) {
      if (questions.length >= target || index >= selected.length) break;
      if (type === 'match') {
        const group = ordered.slice(index, index + 4);
        if (group.length === 4) {
          const question = Q.makeMatchQuestion(group, rng);
          if (question) {
            questions.push(question);
            index += 4;
            continue;
          }
        }
      }
      const item = ordered[index];
      if (!item) break;
      index += 1;
      let question = Q.buildQuestion(type, item, pool, rng);
      if (!question) question = Q.makeMeaningQuestion(item, pool, rng);
      questions.push(question);
    }
    while (questions.length < target) {
      const item = ordered[index] || ordered[questions.length % ordered.length] || pool[0];
      if (!item) break;
      index += 1;
      questions.push(Q.makeMeaningQuestion(item, pool, rng));
    }
    if (!packId) addAdaptiveMixQuestions(questions, mode);
    if (!questions.length) {
      toast('这个课包暂时没有可出的题。');
      return;
    }
    session = {
      mode,
      packId,
      questions,
      index: 0,
      correct: 0,
      answered: 0,
      wrongWords: new Map(),
      done: false,
      startedAt: Date.now(),
      current: { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null }
    };
    screen = 'session';
    render();
    queueAutoPlay();
  }

  function queueAutoPlay() {
    if (AUTOMATION || !session || session.done) return;
    const question = session.questions[session.index];
    if (!question) return;
    setTimeout(() => {
      if (screen === 'session' && session && !session.current.answered && question.audio) speak(question.audio);
    }, 260);
  }

  function currentQuestion() {
    return session ? session.questions[session.index] : null;
  }

  function cloneSnapshot(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pushSessionSnapshot() {
    if (!session) return;
    if (!Array.isArray(session.snapshots)) session.snapshots = [];
    const shell = { ...session, snapshots: [] };
    session.snapshots.push({ session: cloneSnapshot(shell), state: cloneSnapshot(state) });
    if (session.snapshots.length > 40) session.snapshots.shift();
  }

  function sessionBack() {
    if (!session) return;
    const snapshots = Array.isArray(session.snapshots) ? session.snapshots : [];
    if (!snapshots.length) {
      session = null;
      navTo('home');
      return;
    }
    const snapshot = snapshots.pop();
    session = snapshot.session;
    session.snapshots = snapshots;
    state = snapshot.state;
    saveState();
    render();
    toast('已撤销上一题');
  }

  function recordAnswer(question, correct, extra = {}) {
    if (!session || session.current.answered) return;
    pushSessionSnapshot();
    session.current.answered = true;
    session.current.chosenText = extra.chosenText || '';
    session.answered += 1;
    if (correct) {
      session.correct += 1;
      sfx('correct');
    } else {
      sfx('wrong');
    }
    const targets = extra.targets || [question.item];
    for (const item of targets) {
      SRS.review(state, item.id, correct, { type: question.type, selfRating: extra.selfRating, chosenId: extra.chosenId });
      if (!correct) session.wrongWords.set(item.id, item);
    }
    saveState();
    render();
    if (correct) burstConfetti(22);
    if (session.current.answered) {
      const node = document.querySelector('.feedback');
      if (node) node.scrollIntoView({ behavior: state.settings.motion ? 'smooth' : 'auto', block: 'nearest' });
    }
  }

  function recordSelfRating(question, value) {
    if (!session || session.current.answered) return;
    pushSessionSnapshot();
    const correct = value !== 'unknown';
    const targets = [question.item];
    session.current.answered = true;
    session.answered += 1;
    if (correct) {
      session.correct += 1;
      sfx('correct');
    } else {
      sfx('wrong');
      session.wrongWords.set(question.item.id, question.item);
    }
    SRS.review(state, question.item.id, correct, { type: 'see', selfRating: value });
    saveState();
    render();
    if (correct) burstConfetti(14);
  }

  function nextQuestion() {
    if (!session) return;
    session.index += 1;
    if (session.endless && session.index >= session.questions.length - 2) {
      for (let i = 0; i < 10; i += 1) {
        const question = session.factory ? makeSingleQuestion(session.factory) : null;
        if (question) session.questions.push(question);
      }
    }
    if (session.index >= session.questions.length) {
      if (session.mode && session.mode.startsWith('today')) {
        finishTodayStage();
        return;
      }
      session.done = true;
      screen = 'session';
      render();
      return;
    }
    session.current = { answered: false, selectedIndex: null, orderAnswer: [], orderBank: [], match: null };
    render();
    queueAutoPlay();
  }

  function finishEarly() {
    session.done = true;
    render();
  }

  function renderSession() {
    if (!session) return '<div class="empty">没有进行中的练习。</div>';
    if (session.done) return renderSummary();
    const question = currentQuestion();
    if (!question) return renderSummary();
    const item = question.item;
    const current = session.current;
    const answered = current.answered;
    const progress = Math.round((session.index / session.questions.length) * 100);
    let body = '';
    if (question.type === 'see') {
      body = `
        <div class="see-wrap">
          ${visualTile(item)}
          <div class="see-word">${esc(item.word)}<span>${esc(item.phonetic)}</span></div>
          <div class="see-meaning">${item.pos ? `<span class="pos-badge">${esc(item.pos)}</span> ` : ''}${esc(item.meaning)}</div>
        </div>
        ${dnaBlock(item)}
        ${answered ? renderFeedback(question, current.lastCorrect, current.selfRating, current.chosenText) : `
          <div class="self-rate">
            <button class="rate-btn yes" data-action="self-rate" data-value="known"><strong>认识</strong><small>听到就能想起</small></button>
            <button class="rate-btn maybe" data-action="self-rate" data-value="fuzzy"><strong>模糊</strong><small>好像见过</small></button>
            <button class="rate-btn no" data-action="self-rate" data-value="unknown"><strong>不认识</strong><small>回到队列</small></button>
          </div>`}`;
    } else if (question.type === 'match') {
      body = renderMatch(question, current);
    } else if (question.type === 'dictation') {
      body = `
        <div class="spell-wrap">
          <label class="spell-label">听写整句；提示：<strong>${esc(question.hint)}</strong></label>
          <textarea id="dictation-input" class="spell-input dictation-input" rows="2" placeholder="输入你听到的完整句子" ${answered ? 'disabled' : ''}>${answered ? esc(current.answerValue || '') : ''}</textarea>
          <div class="field-row"><button class="primary" data-action="check-dictation" ${answered ? 'disabled' : ''}>检查</button></div>
          <p class="spell-note">不要求标点大小写，按词序和拼写判分。</p>
        </div>`;
    } else if (question.type === 'spelling') {
      body = `
        <div class="spell-wrap">
          <label class="spell-label" for="spell-input">释义：<strong>${esc(question.hint)}</strong></label>
          <div class="spell-row">
            <input id="spell-input" class="spell-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入完整单词" ${answered ? 'disabled' : ''} value="${answered ? esc(current.answerValue || '') : ''}" />
            <button class="primary" data-action="check-spelling" ${answered ? 'disabled' : ''}>检查</button>
          </div>
          <p class="spell-note">不给字母块；拼错会显示正确拼写，并回到错词队列。</p>
        </div>`;
    } else if (question.type === 'order') {
      const bank = current.orderBank.length ? current.orderBank : question.chips;
      body = `
        <div class="order-wrap">
          <div class="order-answer ${current.orderAnswer.length ? '' : 'empty'}" data-role="order-answer">
            ${current.orderAnswer.length ? current.orderAnswer.map((token, i) => `<button class="chip placed" data-action="order-remove" data-index="${i}">${esc(token)}</button>`).join('') : '<span>点下面的词块，按正确顺序排列</span>'}
          </div>
          <div class="order-bank" data-role="order-bank">
            ${bank.map((token, i) => `<button class="chip ${token === null ? 'used' : ''}" data-action="order-add" data-index="${i}" ${token === null || answered ? 'disabled' : ''}>${esc(token || '·')}</button>`).join('')}
          </div>
          <div class="order-actions">
            <button class="primary" data-action="check-order" ${answered || !current.orderAnswer.length ? 'disabled' : ''}>检查顺序</button>
            <button class="ghost" data-action="clear-order" ${answered || !current.orderAnswer.length ? 'disabled' : ''}>清空</button>
          </div>
          <p class="spell-note">原句 ${question.answer.length} 个词；先听整句，再排。</p>
        </div>`;
    } else if (question.type === 'synonym') {
      body = `
        <div class="synonym-wrap">
          ${question.sentence ? `<p class="sentence">${highlight(esc(question.sentence), question.target)}</p><p class="sentence-zh">${esc(question.sentenceZh || '')}</p>` : ''}
          <div class="options">
            ${question.options.map((option, i) => optionTemplate(option, i, answered, current.selectedIndex)).join('')}
          </div>
        </div>`;
    } else {
      body = `
        <div class="options">
          ${question.options.map((option, i) => optionTemplate(option, i, answered, current.selectedIndex)).join('')}
        </div>`;
    }
    return `
      <section class="session-head">
        <div class="session-progress"><i style="width:${progress}%"></i></div>
        <div class="session-meta">
          <span>${session.mode && session.mode.startsWith('today') ? `第 ${session.todayStage}/4 关 · ` : ''}${session.endless ? `${String(session.index + 1).padStart(2, '0')} · 无尽` : `${String(session.index + 1).padStart(2, '0')} / ${String(session.questions.length).padStart(2, '0')}`}</span>
          <span>✓ ${session.correct}</span>
          <button class="ghost-btn small" data-action="session-back">↩ 上一题</button>
          <button class="ghost-btn small" data-action="exit-session">退出</button>
        </div>
      </section>
      <article class="question-card enter" data-qtype="${esc(question.type)}">
        <div class="q-head">
          <span class="q-type">${esc(question.title)}</span>
          <span class="q-mode">${session.mode && session.mode.startsWith('today') ? '今日闯关' : session.mode === 'diagnosis' ? '弱项诊断' : session.mode === 'family' ? '词族训练' : session.mode === 'single' ? (session.endless ? '单项 · 无尽' : '单项') : session.mode === 'contrast' ? '近义辨析' : session.packId ? esc((PACKS.find((p) => p.id === session.packId) || {}).title || '') : '全库加权'}</span>
        </div>
        ${question.type === 'song' && question.source ? `<div class="song-question-source"><span>来自歌单</span><strong>${hoverify(question.source)}</strong></div>` : ''}
        <p class="q-prompt">${hoverify(question.prompt)}</p>
        ${question.type === 'match' || question.type === 'contrast' || question.type === 'song' || question.type === 'cloze' || question.type === 'form' ? '' : `
          <div class="audio-zone">
            <button class="audio-btn" data-action="play" aria-label="播放发音">
              <span class="audio-pulse"></span>
              <span class="audio-icon">${speaking ? '❚❚' : '▶'}</span>
              <span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            </button>
            <div class="audio-meta">
              <strong>${question.type === 'order' || question.type === 'synonym' || question.type === 'dictation' ? '听整句' : '听发音'}</strong>
              <span>点击播放 · 可切 0.7× 慢速</span>
            </div>
            <button class="ghost-btn small" data-action="play-slow">0.7×</button>
          </div>`}
        ${body}
        ${answered && question.type !== 'see' && question.type !== 'match' ? renderFeedback(question, current.lastCorrect, current.selfRating, current.chosenText) : ''}
        ${answered && question.type === 'match' ? renderFeedback(question, current.matchCorrect) : ''}
      </article>`;
  }

  function optionTemplate(option, index, answered, selectedIndex) {
    const classes = ['option'];
    if (answered) {
      if (option.correct) classes.push('is-correct');
      if (selectedIndex === index && !option.correct) classes.push('is-wrong');
    }
    return `<button class="${classes.join(' ')}" data-action="choose" data-index="${index}" ${answered ? 'disabled' : ''}>
      <span class="option-key">${index + 1}</span>
      <span class="option-text">${esc(option.text)}</span>
      ${option.pos ? `<small class="option-pos">${esc(option.pos)}</small>` : ''}
      ${answered && option.correct ? '<span class="option-mark">✓</span>' : ''}
    </button>`;
  }

  function highlight(html, target) {
    const escapedTarget = esc(target).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b(${escapedTarget})\\b`, 'gi');
    return html.replace(regex, '<mark>$1</mark>');
  }

  function questionTranslation(question) {
    if (!question) return '';
    const item = question.item || (question.pairs && question.pairs[0] && question.pairs[0].item);
    if (question.translation) return question.translation;
    if (question.sentenceZh) return question.sentenceZh;
    if (question.type === 'order') return question.translation || '';
    if (question.type === 'dictation' || question.type === 'cloze') return (item.examples && item.examples[0] && item.examples[0].zh) || item.meaning;
    if (question.type === 'form') return question.translation || item.meaning;
    if (question.type === 'song') return '这句歌词暂无人工翻译；可看答案词的释义。';
    if (question.type === 'synonym') return question.sentenceZh || item.meaning;
    if (item) return `${item.word}：${item.meaning}`;
    return '';
  }

  function renderFeedback(question, correct, selfRating, chosenText) {
    const item = question.item || (question.pairs && question.pairs[0].item);
    const label = correct ? '答对了' : '再听一遍';
    const sub = correct ? '保持节奏，下一题。' : '这个词会更快回到队列。';
    return `
      <div class="feedback ${correct ? 'ok' : 'bad'}">
        <div class="feedback-head">
          <span class="feedback-icon">${correct ? '✓' : '×'}</span>
          <div><strong>${label}</strong><small>${sub}${selfRating ? ` · 自评：${selfRating === 'known' ? '认识' : selfRating === 'fuzzy' ? '模糊' : '不认识'}` : ''}</small></div>
          <div class="feedback-word"><strong>${esc(item.word)}</strong><span>${esc(item.phonetic || '')}</span><em>${item.pos ? `${esc(item.pos)} ` : ''}${esc(item.meaning)}</em></div>
        </div>
        ${!correct && chosenText && chosenText !== item.meaning ? `<p class="feedback-choice">你选的是「${esc(chosenText)}」——和正确答案混了。</p>` : ''}
        ${item.visual && item.visual.kind !== 'abstract' ? `<div class="feedback-visual">${visualTile(item)}</div>` : ''}
        ${cultureBlock(item, true)}
        ${contrastBlock(item, true)}
        ${familyBlock(item, true)}
        ${focusBlock(item, true)}
        ${dnaBlock(item)}
        ${(() => { const translation = questionTranslation(question); return translation ? `<details class="q-translation" ${state.settings.translateAfterAnswer ? 'open' : ''}><summary>题干翻译</summary><p>${esc(translation)}</p></details>` : ''; })()}
        <div class="feedback-actions">
          ${exampleAudioButton(item)}
          <button class="primary" data-action="next">下一题 <span>→</span></button>
        </div>
      </div>`;
  }

  function renderMatch(question, current) {
    if (!current.match) {
      current.match = { selectedWord: null, selectedMeaning: null, solved: new Set(), mistakes: 0 };
    }
    const match = current.match;
    return `
      <div class="match-wrap">
        <div class="match-col">
          <span class="match-label">听发音 / 选单词</span>
          ${question.pairs.map((pair) => `
            <button class="match-word ${match.solved.has(pair.id) ? 'solved' : ''} ${match.selectedWord === pair.id ? 'selected' : ''}" data-action="pair-word" data-pair="${esc(pair.id)}" ${match.solved.has(pair.id) ? 'disabled' : ''}>
              <span class="mini-play">▶</span>
              <strong>${esc(pair.word)}</strong>
              <small>${esc(pair.phonetic || '')}${pair.pos ? ` · ${esc(pair.pos)}` : ''}</small>
            </button>`).join('')}
        </div>
        <div class="match-col">
          <span class="match-label">选中文意思</span>
          ${question.meanings.map((pair) => `
            <button class="match-meaning ${match.solved.has(pair.id) ? 'solved' : ''} ${match.selectedMeaning === pair.id ? 'selected' : ''}" data-action="pair-meaning" data-pair="${esc(pair.id)}" ${match.solved.has(pair.id) ? 'disabled' : ''}>
              ${esc(pair.meaning)}
            </button>`).join('')}
        </div>
      </div>
      <div class="match-status"><span>${match.solved.size} / 4 组</span><span>${match.mistakes ? `连错 ${match.mistakes} 次` : '先点单词再点意思'}</span></div>`;
  }

  function renderSummary() {
    const total = session.answered;
    const correct = session.correct;
    const rate = total ? correct / total : 0;
    const weak = Array.from(session.wrongWords.values());
    return `
      <section class="summary">
        <div class="summary-hero">
          ${ringSvg(rate, '本组正确率', 150)}
          <div>
            <span class="eyebrow"><i></i> SESSION COMPLETE</span>
            <h1>${rate >= 0.8 ? '耳朵醒了。' : rate >= 0.5 ? '在路上了。' : '再来一轮。'}</h1>
            <p>${total} 题里答对 ${correct} 题。${weak.length ? `有 ${weak.length} 个词会更快回到队列。` : '本组没有新增错词。'}</p>
            <div class="summary-actions">
              <button class="primary" data-action="start" data-mode="mix">再来一组</button>
              ${weak.length ? `<button class="ghost" data-action="start" data-mode="review">复习错词</button>` : ''}
              <button class="ghost" data-action="nav" data-screen="home">回到今日</button>
            </div>
          </div>
        </div>
        ${weak.length ? `
          <div class="summary-weak">
            <h3>本组错词</h3>
            <div class="weak-list">
              ${weak.slice(0, 8).map((item) => `<button class="weak-item" data-action="play-word" data-id="${esc(item.id)}"><strong>${esc(item.word)}</strong><span>${item.pos ? `${esc(item.pos)} ` : ''}${esc(item.meaning)}</span><em>▶</em></button>`).join('')}
            </div>
          </div>` : ''}
        <div class="summary-stats">
          ${statCard('本组正确率', pct(rate), `${correct}/${total}`, 'tone-cyan')}
          ${statCard('新增错词', weak.length, '5 分钟后优先回队列', 'tone-pink')}
          ${statCard('全库掌握度', pct(stats().mastery), '按词加权平均', 'tone-green')}
        </div>
      </section>`;
  }

  function renderDashboard() {
    const s = stats();
    const diag = SRS.diagnose(ALL, state, Date.now());
    const focusList = ALL
      .filter((item) => mistakeCount(item) > 0 && (focusFor(item).note || focusFor(item).pairs.length || item.seed))
      .sort((a, b) => mistakeCount(b) - mistakeCount(a))
      .slice(0, 6);
    const day = currentDay();
    const streak = streakDays();
    const weak = ALL.filter((item) => {
      const ws = SRS.wordState(state, item.id);
      return ws.seen && (ws.wrong || 0) > 0 && SRS.masteryScore(ws) < 0.5;
    }).sort((a, b) => SRS.masteryScore(SRS.wordState(state, a.id)) - SRS.masteryScore(SRS.wordState(state, b.id))).slice(0, 8);
    const typeEntries = Object.entries(state.history.byType || {});
    const visual = DATA.meta.coverage;
    return `
      <section class="section-head">
        <div><span class="eyebrow small">MASTERY</span><h2>掌握度面板</h2></div>
        <span class="muted">${DATA.meta.coreCount} 词 · 按掌握度排复习</span>
      </section>
      <section class="dashboard-grid">
        <div class="panel mastery-panel">
          ${ringSvg(s.mastery, '全词库掌握度', 176)}
          <div class="mastery-copy">
            <h3>${s.mastered} 个词已掌握</h3>
            <p>掌握度 = 盒位 55% + 正确率 30% + 连对 15%。到期词会加权优先，答错 5 分钟后回队列。</p>
            <div class="mini-stats"><span><strong>${s.seen}</strong> 已见</span><span><strong>${s.due}</strong> 到期</span><span><strong>${s.weak}</strong> 薄弱</span><span><strong>${pct(s.accuracy)}</strong> 总正确率</span></div>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>15 天节奏</h3><span>DAY ${day} / 15 · ${streak} 天连续</span></div>
          <div class="day-bars">
            ${Array.from({ length: 15 }, (_, i) => {
              const key = SRS.dayKey(state.createdAt + i * DAY_MS);
              const daily = state.history.daily[key];
              const height = daily ? Math.min(100, 18 + daily.total * 2) : 6;
              return `<div class="day-bar ${i + 1 === day ? 'now' : ''} ${daily ? 'has-data' : ''}"><i style="height:${height}%"></i><span>${i + 1}</span></div>`;
            }).join('')}
          </div>
          <p class="panel-note">15 天不是背完 2607 词，而是把高频词练到“听到能反应”。每天 15–25 题，错词自动回炉。</p>
        </div>
      </section>

      <section class="panel coverage-panel">
        <div class="panel-head"><h3>学习材料覆盖</h3><span>不是只有 72 个精讲种子</span></div>
        <div class="coverage-stats">
          <div><strong>${DATA.meta.coreCount}</strong><span>核心词</span></div>
          <div><strong>${DATA.meta.handout ? DATA.meta.handout.matchedCore : 0}</strong><span>讲义页码</span></div>
          <div><strong>${DATA.meta.contrastGroups || 0}</strong><span>近义辨析组</span></div>
          <div><strong>${DATA.meta.families || 0}</strong><span>词族</span></div>
          <div><strong>${DATA.meta.focus ? DATA.meta.focus.notes : 0}</strong><span>邪门记忆卡</span></div>
          <div><strong>${DATA.meta.coverage.visualizable}</strong><span>直接可配图</span></div>
        </div>
        <p class="panel-note">72 只是人工精讲种子；632 组辨析、16 组词族、1987 个讲义页码、记忆卡和频率权重都算学习材料。高频词 ${HIGH_COUNT} 个；例句/语境基础词 ${DATA.meta.commonCount || 0} 个（悬停可查）；${DATA.meta.inflectedCount || 0} 个词有词形变化。</p>
      </section>

      <section class="panel diagnosis-panel">
        <div class="panel-head"><h3>弱项诊断</h3><span>从作答记录推断</span></div>
        <div class="diagnosis-grid">
          <div class="diag-card diag-confusion"><span>易混词</span><strong>${diag.errors.confusion}</strong><p>${diag.confusions.length ? diag.confusions.slice(0, 3).map((c) => `${c.a.word} ↔ ${c.b.word}`).join(' · ') : '还没有混词记录'}</p></div>
          <div class="diag-card diag-partial"><span>多义 / 部分</span><strong>${diag.partial.length}</strong><p>${diag.partial.length ? diag.partial.slice(0, 4).map((entry) => entry.item.word).join(' · ') : '还没有部分认识记录'}</p></div>
          <div class="diag-card diag-spelling"><span>拼写薄弱</span><strong>${diag.errors.spelling}</strong><p>${diag.spelling.length ? diag.spelling.slice(0, 4).map((entry) => entry.item.word).join(' · ') : '还没有拼写错误'}</p></div>
          <div class="diag-card diag-listening"><span>听辨薄弱</span><strong>${diag.errors.listening}</strong><p>${diag.listening.length ? diag.listening.slice(0, 4).map((entry) => entry.item.word).join(' · ') : '还没有听辨错误'}</p></div>
        </div>
        <div class="diagnosis-foot">
          <span>诊断会从你选错的选项、拼写错误和自评“模糊”里找线索；只玩一种题型时，系统也会在诊断训练里补抽其他题型。</span>
          <button class="primary" data-action="start-diagnosis">针对性训练</button>
        </div>
      </section>

      ${focusList.length ? `<section class="panel focus-panel">
        <div class="panel-head"><h3>重点讲解</h3><span>按你的错误次数排</span></div>
        <div class="focus-list">
          ${focusList.map((item) => `<button class="focus-word" data-action="open-detail" data-id="${esc(item.id)}"><strong>${esc(item.word)}</strong><span>${item.pos ? `${esc(item.pos)} ` : ''}${esc(item.meaning)}</span><em>错 ${mistakeCount(item)} 次</em></button>`).join('')}
        </div>
      </section>` : ''}

      <section class="dashboard-grid two">
        <div class="panel">
          <div class="panel-head"><h3>主题包掌握度</h3><span>错词优先</span></div>
          <div class="pack-bars">
            ${PACKS.map((pack) => {
              const ps = packStats(pack);
              return `<div class="pack-bar-row"><span>${esc(pack.emoji)} ${esc(pack.title)}</span><div class="bar"><i style="width:${Math.max(2, Math.round(ps.mastery * 100))}%;--pack:${esc(pack.color)}"></i></div><strong>${pct(ps.mastery)}</strong></div>`;
            }).join('')}
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>题型正确率</h3><span>按作答统计</span></div>
          ${typeEntries.length ? `<div class="pack-bars">${typeEntries.map(([type, value]) => {
            const rate = value.total ? value.correct / value.total : 0;
            return `<div class="pack-bar-row"><span>${esc(typeLabel(type))}</span><div class="bar"><i style="width:${Math.max(2, Math.round(rate * 100))}%;--pack:#5eead4"></i></div><strong>${pct(rate)}</strong></div>`;
          }).join('')}</div>` : '<p class="panel-note">还没有作答记录。开始一组，这里会出现各题型正确率。</p>'}
        </div>
      </section>

      <section class="dashboard-grid two">
        <div class="panel">
          <div class="panel-head"><h3>配图覆盖分析</h3><span>2607 词</span></div>
          <div class="coverage-figure">
            <div class="coverage-big"><strong>${Math.round(visual.ratio * 100)}%</strong><span>可直接描绘</span></div>
            <div class="coverage-bars">
              <div><span>直接可画</span><i><b style="width:${visual.ratio * 100}%"></b></i><strong>${visual.visualizable}</strong></div>
              <div><span>场景化候选</span><i><b style="width:${(visual.sceneCandidates / visual.total) * 100}%"></b></i><strong>${visual.sceneCandidates}</strong></div>
              <div><span>抽象词 DNA</span><i><b style="width:${(1 - visual.budgetRatio) * 100}%"></b></i><strong>${visual.total - visual.visualizable - visual.sceneCandidates}</strong></div>
            </div>
          </div>
          <p class="panel-note">结论：真正像图鉴一样直接配图的约 ${Math.round(visual.ratio * 100)}%；把场景化/隐喻候选算上，40% 是配图预算上限。抽象词不硬配图，走词根 + 搭配 + 例句。</p>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>薄弱词</h3><span>点词可听</span></div>
          ${weak.length ? `<div class="weak-list">${weak.map((item) => `<button class="weak-item" data-action="play-word" data-id="${esc(item.id)}"><strong>${esc(item.word)}</strong><span>${item.pos ? `${esc(item.pos)} ` : ''}${esc(item.meaning)}</span><em>${pct(SRS.masteryScore(SRS.wordState(state, item.id)))}</em></button>`).join('')}</div>` : '<p class="panel-note">还没有薄弱词。开始一组混合训练吧。</p>'}
        </div>
      </section>

      <div class="dashboard-actions">
        <button class="primary" data-action="start" data-mode="review">复习到期 / 错词</button>
        <button class="ghost" data-action="nav" data-screen="library">打开 2607 词库</button>
      </div>`;
  }

  function typeLabel(type) {
    return ({ meaning: '听音选义', word: '听音选词', spelling: '听音拼写', order: '句子排序', synonym: '同义替换', cloze: '选词填空', dictation: '听写句子', form: '词形填空', lookalike: '形近词选义', match: '听音连线', see: '听音看义', song: '歌词填空' })[type] || type;
  }

  function filteredLibrary() {
    const query = ui.libraryQuery.trim().toLowerCase();
    return ALL.filter((item) => {
      const ws = SRS.wordState(state, item.id);
      if (ui.libraryFilter === 'seed' && !item.seed) return false;
      if (ui.libraryFilter === 'focus' && !item.seed && !focusFor(item).note && !focusFor(item).pairs.length) return false;
      if (ui.libraryFilter === 'handout' && !item.handoutPage) return false;
      if (ui.libraryFilter === 'family' && !familyFor(item)) return false;
      if (ui.libraryFilter === 'high' && item.examPriority < 0.75) return false;
      if (ui.libraryFilter === 'culture' && !cultureFor(item)) return false;
      if (ui.libraryFilter === 'visual' && item.visual.kind === 'abstract') return false;
      if (ui.libraryFilter === 'weak' && !((ws.wrong || 0) > 0)) return false;
      if (ui.libraryFilter === 'unseen' && ws.seen) return false;
      if (!query) return true;
      return [
        item.word,
        item.meaning,
        item.root && item.root.form,
        item.root && item.root.note,
        ...(item.collocations || []),
        ...(item.synonyms || []),
        ...(item.examples || []).map((example) => `${example.en} ${example.zh}`),
        focusSearchText(item),
        familyFor(item) ? `${familyFor(item).title} ${familyFor(item).note} ${familyFor(item).members.map((m) => `${m.word} ${m.pos} ${m.meaning}`).join(' ')}` : '',
        cultureFor(item) ? `${cultureFor(item).tags.join(' ')} ${cultureFor(item).hooks.map((hook) => `${hook.title} ${hook.text}`).join(' ')}` : ''
      ].filter(Boolean).join(' ').toLowerCase().includes(query);
    });
  }

  function renderLibrary() {
    return `
      <section class="section-head">
        <div><span class="eyebrow small">WORD BANK</span><h2>2607 词库</h2></div>
        <span class="muted">听音 · 看义 · 词根 · 搭配</span>
      </section>
      <div class="library-toolbar">
        <input id="library-search" class="search-input" type="search" placeholder="搜单词 / 释义 / 搭配 / 辨析…" value="${esc(ui.libraryQuery)}" autocomplete="off" />
        <div class="filter-chips">
          ${[['all', '全部'], ['high', '高频'], ['seed', '精讲 72'], ['focus', '辨析/精讲'], ['family', '词族'], ['culture', '文化联想'], ['handout', '讲义覆盖'], ['visual', '可配图'], ['weak', '薄弱'], ['unseen', '未学']].map(([value, label]) => `<button class="chip ${ui.libraryFilter === value ? 'active' : ''}" data-action="library-filter" data-filter="${value}">${label}</button>`).join('')}
        </div>
      </div>
      <div id="library-list">${renderLibraryListHtml()}</div>`;
  }

  function renderLibraryListHtml() {
    const list = filteredLibrary();
    const visible = list.slice(0, ui.libraryLimit);
    return `
      <div class="library-count">${list.length} 个词 · 显示 ${visible.length} 个</div>
      <div class="word-list">
        ${visible.map((item) => {
          const ws = SRS.wordState(state, item.id);
          const mastery = SRS.masteryScore(ws);
          return `<button class="word-row" data-action="detail" data-id="${esc(item.id)}">
            <span class="word-main"><strong>${esc(item.word)}</strong><small>${esc(item.phonetic || '')}${item.pos ? ` · ${esc(item.pos)}` : ''}</small></span>
            <span class="word-meaning">${esc(item.meaning)}</span>
            <span class="word-tags">${item.seed ? '<em class="tag tag-seed">精讲</em>' : ''}${item.examPriority >= 0.75 ? '<em class="tag tag-high">高频</em>' : ''}${item.handoutPage ? `<em class="tag tag-handout">讲义 p.${item.handoutPage}</em>` : ''}${visualBadge(item)}${ws.seen ? `<em class="tag tag-mastery">${pct(mastery)}</em>` : '<em class="tag">未学</em>'}</span>
            <span class="word-play" data-action="play-word" data-id="${esc(item.id)}" role="button" aria-label="播放 ${esc(item.word)}">▶</span>
          </button>`;
        }).join('')}
      </div>
      ${visible.length < list.length ? `<button class="ghost load-more" data-action="library-more">再显示 ${Math.min(120, list.length - visible.length)} 个</button>` : ''}`;
  }

  function songContextBlock(item) {
    if (!detailSong || !detailSong.song) return '';
    const { playlist, song } = detailSong;
    const snippet = song.snippets && song.snippets[item.id];
    return `<div class="song-context">
      ${song.cover ? `<img class="song-cover" src="${esc(song.cover)}" alt="${esc(song.title)} 封面" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : '<div class="song-cover song-cover-empty">♪</div>'}
      <div class="song-context-body">
        <span class="eyebrow small">来自歌单 · ${esc(playlist.title)}</span>
        <h4>${hoverify(song.title)}</h4>
        <p class="muted">${hoverify(song.artist)}</p>
        ${snippet ? `<blockquote>${hoverify(snippet)}</blockquote><p class="song-word"><span class="pos-badge">${esc(item.pos || '')}</span> ${esc(item.meaning)}</p>` : '<p class="muted">这首歌暂无单行歌词片段；先看词义和官方播放。</p>'}
        <a class="song-link" href="${esc(song.url)}" target="_blank" rel="noopener">去官方播放 →</a>
        <p class="panel-note">只显示命中词所在的一行歌词，不嵌全文/音频。</p>
      </div>
    </div>`;
  }

  function renderDetail(item) {
    const ws = SRS.wordState(state, item.id);
    return `
      <div class="drawer-backdrop" data-action="close-detail"></div>
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(item.word)} 详情">
        <button class="drawer-back" data-action="close-detail" aria-label="返回">← 返回</button>
        <button class="drawer-close" data-action="close-detail" aria-label="关闭">×</button>
        <div class="drawer-top">
          <span class="badge ${item.seed ? 'badge-seed' : 'badge-muted'}">${item.seed ? '精讲种子' : '核心词库'}</span>
          ${visualBadge(item)}
          <span class="badge badge-muted">Band ${item.band}</span>
        </div>
        <h2 class="drawer-word">${esc(item.word)}<span>${esc(item.phonetic || '')}</span></h2>
        <p class="drawer-meaning">${item.pos ? `<span class="pos-badge">${esc(item.pos)}</span> ` : ''}${esc(item.meaning)}</p>
        ${formsBlock(item)}
        <div class="drawer-actions">
          <button class="primary" data-action="play-word" data-id="${esc(item.id)}">听发音</button>
          ${exampleAudioButton(item)}
          <button class="ghost" data-action="mark-known" data-id="${esc(item.id)}">标记认识</button>
          <button class="ghost" data-action="mark-unknown" data-id="${esc(item.id)}">标记不认识</button>
        </div>
        ${mistakeCount(item) >= 2 ? `<div class="review-warning">这个词你已经错了 ${mistakeCount(item)} 次，重点看下面。</div>` : ''}
        ${songContextBlock(item)}
        ${visualTile(item)}
        ${cultureBlock(item)}
        ${contrastBlock(item)}
        ${familyBlock(item)}
        ${focusBlock(item)}
        ${dnaBlock(item)}
        <div class="drawer-meta">
          <span>掌握度 ${pct(SRS.masteryScore(ws))}</span>
          <span>作答 ${ws.correct + ws.wrong} 次</span>
          <span>盒位 ${ws.box} / ${SRS.MAX_BOX}</span>
          <span>词频 ${item.freqRank || '—'}</span>
          <span>${item.handoutPage ? `讲义 p.${item.handoutPage}` : '讲义未覆盖'}</span>
          <span>考试权重 ${item.priorityLabel === 'high' ? '高' : item.priorityLabel === 'mid' ? '中' : '低'}</span>
          <span>FSRS ${ws.fsrs ? `${ws.fsrs.stability.toFixed(1)} 天稳定度` : '待复习'}</span>
        </div>
        <p class="drawer-note">${item.seed ? '这个词来自 72 词精讲种子，例句为原创考试语境。' : '这个词来自 2607 核心词库；词根、搭配、例句会按覆盖优先级逐步补齐。'}</p>
      </aside>`;
  }

  function applyImportedState(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== SRS.VERSION) throw new Error('版本不匹配');
    if (!raw.words || typeof raw.words !== 'object') throw new Error('缺少词状态');
    const base = SRS.createState();
    state = {
      ...base,
      ...raw,
      words: raw.words,
      history: { ...base.history, ...(raw.history || {}) },
      settings: { ...base.settings, ...(raw.settings || {}) },
      sweep: raw.sweep || null
    };
    saveState();
    session = null;
    detailId = null;
    ui.syncCode = '';
    render();
  }

  function downloadProgress() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `cet4-listening-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('进度文件已导出。');
  }

  function importProgressFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        applyImportedState(JSON.parse(String(reader.result)));
        toast('进度已导入。');
      } catch (error) {
        toast(`导入失败：${error.message}`);
      }
    };
    reader.onerror = () => toast('读取文件失败。');
    reader.readAsText(file);
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToBytes(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function encodeState(value) {
    const json = JSON.stringify(value);
    if (typeof CompressionStream === 'function' && typeof Response === 'function') {
      try {
        const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
        const buffer = await new Response(stream).arrayBuffer();
        return `v1g:${bytesToBase64(new Uint8Array(buffer))}`;
      } catch (error) {
        console.warn('压缩失败，回退到纯文本同步码', error);
      }
    }
    return `v1:${bytesToBase64(new TextEncoder().encode(json))}`;
  }

  async function decodeState(code) {
    const trimmed = String(code || '').trim();
    if (trimmed.startsWith('v1g:')) {
      if (typeof DecompressionStream !== 'function') throw new Error('当前浏览器不支持解压同步码');
      const bytes = base64ToBytes(trimmed.slice(4));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return JSON.parse(await new Response(stream).text());
    }
    if (trimmed.startsWith('v1:')) {
      return JSON.parse(new TextDecoder().decode(base64ToBytes(trimmed.slice(3))));
    }
    throw new Error('同步码格式不正确');
  }

  async function makeSyncCode() {
    try {
      ui.syncCode = await encodeState(state);
      render();
      try {
        await navigator.clipboard.writeText(ui.syncCode);
        toast('同步码已生成并复制；可发到另一台设备导入。');
      } catch {
        toast('同步码已生成；请手动复制文本框内容。');
      }
    } catch (error) {
      toast(`生成失败：${error.message}`);
    }
  }

  async function importSyncCode() {
    const input = document.getElementById('sync-code-input');
    const code = input ? input.value : '';
    if (!code.trim()) {
      toast('请先粘贴同步码。');
      return;
    }
    try {
      const raw = await decodeState(code);
      applyImportedState(raw);
      toast('同步码已导入。');
    } catch (error) {
      toast(`导入失败：${error.message}`);
    }
  }

  function renderSettings() {
    return `
      <section class="section-head">
        <div><span class="eyebrow small">SETTINGS</span><h2>设置</h2></div>
        <span class="muted">声音、语速、动效与进度</span>
      </section>
      <div class="settings-grid">
        <div class="panel">
          <div class="panel-head"><h3>发音</h3><span>speechSynthesis</span></div>
          <label class="field"><span>声音</span>
            <select id="voice-select" data-action="voice-change">
              ${voices.length ? voices.map((voice) => `<option value="${esc(voice.voiceURI)}" ${state.settings.voice === voice.voiceURI ? 'selected' : ''}>${esc(displayVoiceName(voice))}</option>`).join('') : '<option value="">系统默认（未发现英文语音）</option>'}
            </select>
          </label>
          <label class="field"><span>语速 <b id="rate-value">${state.settings.rate.toFixed(2)}×</b></span><input type="range" min="0.5" max="1.3" step="0.05" value="${state.settings.rate}" data-setting="rate" /></label>
          <label class="field"><span>音量 <b id="volume-value">${Math.round(state.settings.volume * 100)}%</b></span><input type="range" min="0" max="1" step="0.05" value="${state.settings.volume}" data-setting="volume" /></label>
          <div class="field-row"><button class="ghost" data-action="test-voice">测试语音</button><span class="muted">按需朗读，不预生成音频</span></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>练习</h3><span>只保存在本地</span></div>
          <label class="field"><span>每日新词目标 <b id="new-value">${state.settings.newPerDay}</b></span><input type="range" min="5" max="40" step="5" value="${state.settings.newPerDay}" data-setting="newPerDay" /></label>
          <div class="toggle-row"><span>音效</span><button class="toggle ${state.settings.sfx ? 'on' : ''}" data-action="toggle" data-setting="sfx" aria-pressed="${state.settings.sfx}"><i></i></button></div>
          <div class="toggle-row"><span>动效</span><button class="toggle ${state.settings.motion ? 'on' : ''}" data-action="toggle" data-setting="motion" aria-pressed="${state.settings.motion}"><i></i></button></div>
          <div class="toggle-row"><span>优先在线发音 <small class="muted">不用浏览器机械音</small></span><button class="toggle ${state.settings.onlineTts !== false ? 'on' : ''}" data-action="toggle" data-setting="onlineTts" aria-pressed="${state.settings.onlineTts !== false}"><i></i></button></div>
          <div class="toggle-row"><span>答后显示题干翻译 <small class="muted">可折叠</small></span><button class="toggle ${state.settings.translateAfterAnswer ? 'on' : ''}" data-action="toggle" data-setting="translateAfterAnswer" aria-pressed="${state.settings.translateAfterAnswer}"><i></i></button></div>
          <div class="toggle-row"><span>系统语音兜底 <small class="muted">机械音，默认关</small></span><button class="toggle ${state.settings.systemTtsFallback ? 'on' : ''}" data-action="toggle" data-setting="systemTtsFallback" aria-pressed="${state.settings.systemTtsFallback}"><i></i></button></div>
          <div class="toggle-row"><span>减少动效（系统偏好）</span><span class="muted">${window.matchMedia('(prefers-reduced-motion: reduce)').matches ? '已检测到' : '未开启'}</span></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>进度</h3><span>${state.history.total} 次作答</span></div>
          <div class="mini-stats"><span><strong>${stats().mastered}</strong> 已掌握</span><span><strong>${stats().weak}</strong> 薄弱</span><span><strong>${state.words ? Object.keys(state.words).length : 0}</strong> 有记录</span></div>
          <div class="field-row">
            <button class="ghost danger" data-action="reset">清空进度</button>
          </div>
          <p class="panel-note">清空只影响这台浏览器的 localStorage，不会动仓库数据。</p>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>离线语音 Kokoro</h3><span>${state.settings.offlineVoice ? '已启用' : '未启用'}</span></div>
        <p class="panel-note">首次下载约 110MB（模型 + WASM），之后离线可用、任意单词/句子都能读；比系统机械音自然。下载会占手机存储，流量不足时别点。</p>
        <div class="field-row"><button class="ghost" data-action="enable-kokoro">${state.settings.offlineVoice ? '检查/重新加载' : '启用离线语音（约 110MB）'}</button>${state.settings.offlineVoice ? '<button class="ghost" data-action="disable-kokoro">关闭离线语音</button>' : ''}</div>
      </div>
      <details class="settings-fold"><summary>数据、备份与同步</summary>
      <div class="panel">
        <div class="panel-head"><h3>本地自动备份</h3><span>${backupInfo() ? new Date(backupInfo().at).toLocaleString() : '暂无备份'}</span></div>
        <p class="panel-note">每次保存前会把上一份进度写成本地备份；浏览器清数据/换设备/换链接仍可能丢，重要进度请导出文件或生成同步码。当前备份包含 ${backupInfo() ? backupInfo().words : 0} 个词。</p>
        <button class="ghost" data-action="restore-backup">恢复上一份备份</button>
      </div>
      <div class="panel sync-panel">
        <div class="panel-head"><h3>数据与同步</h3><span>本机 localStorage</span></div>
        <p class="panel-note">同一台设备、同一个浏览器会自动保留进度；手机和电脑是两份独立数据。自动同步需要后端，当前先提供「导出/导入文件」和「同步码」两种手动搬运方式。</p>
        <div class="field-row">
          <button class="ghost" data-action="export-progress">导出进度文件</button>
          <button class="ghost" data-action="import-progress">导入进度文件</button>
          <input id="import-progress-file" type="file" accept="application/json,.json" hidden />
        </div>
        <div class="sync-code-box">
          <div class="field-row">
            <button class="ghost" data-action="make-sync-code">生成同步码</button>
            <button class="ghost" data-action="import-sync-code">导入同步码</button>
            ${ui.syncCode ? `<span class="muted">${ui.syncCode.length} 字符</span>` : ''}
          </div>
          <textarea id="sync-code-input" class="sync-code-input" spellcheck="false" placeholder="生成后复制这段码；或在另一台设备粘贴后点「导入同步码」。">${esc(ui.syncCode)}</textarea>
        </div>
      </div>
      <div class="panel data-panel">
        <div class="panel-head"><h3>数据与边界</h3><span>data/cet4-listening</span></div>
        <p>${DATA.meta.coreCount} 个核心词；${DATA.meta.seedCount} 个精讲种子；直接可配图 ${DATA.meta.coverage.visualizable} 个，场景候选 ${DATA.meta.coverage.sceneCandidates} 个。发音使用浏览器系统语音，可切声音和语速；不预生成 2607 个音频。</p>
        <p class="muted">例句为原创考试语境，不是真题原文。词义与音标来自 ECDICT（MIT）；配图比例为启发式估算，落地前需人工复核与授权确认。</p>
      </div>
      </details>`;
  }

  function render() {
    hideDictTip();
    const app = document.getElementById('app');
    if (!app) return;
    let html = '';
    if (screen === 'home') html = renderHome();
    else if (screen === 'session') html = renderSession();
    else if (screen === 'sweep') html = renderSweep();
    else if (screen === 'quick') html = renderQuick();
    else if (screen === 'today-done') html = renderTodayDone();
    else if (screen === 'custom') html = renderCustomTest();
    else if (screen === 'matching') html = renderMatching();
    else if (screen === 'contrast') html = renderContrast();
    else if (screen === 'playlists') html = renderPlaylists();
    else if (screen === 'dashboard') html = renderDashboard();
    else if (screen === 'library') html = renderLibrary();
    else if (screen === 'settings') html = renderSettings();
    app.innerHTML = html;
    const overlay = document.getElementById('overlay');
    if (overlay) {
      const detail = screen === 'library' && detailId ? INDEX.byId.get(detailId) : null;
      overlay.innerHTML = detail ? renderDetail(detail) : '';
    }
    document.body.classList.toggle('reduce-motion', !state.settings.motion);
    app.classList.remove('screen-enter');
    void app.offsetWidth;
    app.classList.add('screen-enter');
    document.querySelectorAll('.nav button').forEach((button) => {
      button.classList.toggle('active', button.dataset.screen === screen);
    });
    const s = stats();
    const streakNode = document.getElementById('top-streak');
    const masteryNode = document.getElementById('top-mastery');
    if (streakNode) streakNode.textContent = `🔥 ${streakDays()}`;
    if (masteryNode) masteryNode.textContent = pct(s.mastery);
    if (screen === 'library') {
      const search = document.getElementById('library-search');
      if (search && ui.libraryQuery && document.activeElement !== search) {
        search.value = ui.libraryQuery;
      }
    }
    if (screen === 'session' && session && !session.done && session.current) {
      const question = currentQuestion();
      if (question && question.type === 'spelling' && !session.current.answered) {
        const input = document.getElementById('spell-input');
        if (input) input.focus();
      }
      if (question && question.type === 'order') {
        session.current.orderBank = session.current.orderBank.length ? session.current.orderBank : question.chips.slice();
      }
    }
  }

  function navTo(next) {
    screen = next;
    detailId = null;
    detailSong = null;
    detailOrigin = 'library';
    render();
  }

  function chooseOption(index) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || !question.options) return;
    const option = question.options[index];
    if (!option) return;
    session.current.selectedIndex = index;
    session.current.lastCorrect = option.correct;
    recordAnswer(question, option.correct, { chosenId: option.itemId, chosenText: option.text });
  }

  function checkDictation() {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    const input = document.getElementById('dictation-input');
    if (!question || !input) return;
    const value = input.value;
    session.current.answerValue = value;
    recordAnswer(question, Q.spellingMatches(value, question.answer), { chosenText: value });
  }

  function checkSpelling() {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'spelling') return;
    const input = document.getElementById('spell-input');
    const value = input ? input.value : '';
    session.current.answerValue = value;
    const correct = Q.spellingMatches(value, question.answer);
    session.current.lastCorrect = correct;
    recordAnswer(question, correct);
  }

  function orderAdd(index) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'order') return;
    const bank = session.current.orderBank;
    if (bank[index] == null) return;
    session.current.orderAnswer.push(bank[index]);
    bank[index] = null;
    render();
  }

  function orderRemove(index) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'order') return;
    const token = session.current.orderAnswer[index];
    session.current.orderAnswer.splice(index, 1);
    const bank = session.current.orderBank;
    const slot = bank.indexOf(null);
    if (slot >= 0) bank[slot] = token;
    render();
  }

  function checkOrder() {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'order') return;
    const answer = session.current.orderAnswer.join(' ');
    const correct = Q.normalizeAnswer(answer) === Q.normalizeAnswer(question.answer.join(' '));
    session.current.lastCorrect = correct;
    recordAnswer(question, correct);
  }

  function currentMatch() {
    if (!session || !session.current.match) return null;
    return session.current.match;
  }

  function pairWord(pairId) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'match') return;
    const match = currentMatch();
    if (!match || match.solved.has(pairId)) return;
    match.selectedWord = pairId;
    const pair = question.pairs.find((entry) => entry.id === pairId);
    if (pair) speak(pair.word);
    render();
  }

  function pairMeaning(pairId) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question || question.type !== 'match') return;
    const match = currentMatch();
    if (!match || match.solved.has(pairId)) return;
    if (!match.selectedWord) {
      toast('先点左边一个单词，再点它的中文意思。');
      return;
    }
    if (match.selectedWord === pairId) {
      match.solved.add(pairId);
      match.selectedWord = null;
      match.selectedMeaning = null;
      sfx('correct');
      if (match.solved.size === 4) {
        const correct = match.mistakes <= 1;
        session.current.matchCorrect = correct;
        session.current.answered = true;
        session.answered += 1;
        if (correct) session.correct += 1;
        for (const pair of question.pairs) {
          SRS.review(state, pair.item.id, correct, { type: 'match' });
          if (!correct) session.wrongWords.set(pair.item.id, pair.item);
        }
        saveState();
        if (correct) {
          sfx('correct');
          burstConfetti(30);
        } else {
          sfx('wrong');
        }
      }
      render();
    } else {
      match.mistakes += 1;
      match.selectedWord = null;
      match.selectedMeaning = null;
      sfx('wrong');
      render();
      toast('没连上，再听一次。');
    }
  }

  function selfRate(value) {
    if (!session || session.current.answered) return;
    const question = currentQuestion();
    if (!question) return;
    session.current.lastCorrect = value !== 'unknown';
    session.current.selfRating = value;
    recordSelfRating(question, value);
  }

  function markWord(id, known) {
    const item = INDEX.byId.get(id);
    if (!item) return;
    SRS.review(state, id, known, { type: 'library' });
    saveState();
    toast(known ? `已标记「${item.word}」为认识` : `已把「${item.word}」放回错词队列`);
    render();
  }

  function playExample(id) {
    const item = INDEX.byId.get(id);
    if (!item || !item.examples || !item.examples[0]) return;
    speak(item.examples[0].en);
  }

  function dictLookup(raw) {
    const word = String(raw || '').toLowerCase().replace(/[^a-z'-]/g, '');
    if (!word) return null;
    return INDEX.byId.get(word) || INDEX.byId.get(word.replace(/s$/, '')) || INDEX.byId.get(word.replace(/ed$/, '')) || INDEX.byId.get(word.replace(/ing$/, '')) || COMMON_BY_WORD.get(word) || COMMON_BY_WORD.get(word.replace(/s$/, '')) || COMMON_BY_WORD.get(word.replace(/ed$/, '')) || COMMON_BY_WORD.get(word.replace(/ing$/, '')) || null;
  }

  function showDictTip(term) {
    const tip = document.getElementById('dict-tip');
    if (!tip) return;
    const phrase = term.dataset.phrase || '';
    const word = phrase || term.dataset.word || term.textContent;
    const item = phrase ? null : dictLookup(word);
    if (phrase) {
      const parts = phrase.split(/\s+/).map((part) => dictLookup(part)).filter((part) => part && !FUNCTION_WORDS.has(part.word.toLowerCase()));
      tip.innerHTML = `<div class="dict-tip-head"><strong>${esc(phrase)}</strong><span>固定搭配</span><button class="dict-play" data-dict-play="${esc(phrase)}" aria-label="播放搭配">▶</button></div><p>${parts.map((part) => `<span class="pos-badge">${esc(part.pos || '')}</span> ${esc(part.word)} ${esc(part.meaning)}`).join('；') || '逐词悬停可查'}</p><small>整条搭配 · 点击朗读</small>`;
      tip.hidden = false;
      const rect = term.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 24);
      tip.style.width = `${width}px`;
      tip.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2))}px`;
      let top = rect.bottom + 8;
      if (top + 150 > window.innerHeight) top = Math.max(12, rect.top - 150);
      tip.style.top = `${top}px`;
      return;
    }
    tip.innerHTML = `<div class="dict-tip-head"><strong>${esc(item ? item.word : word)}</strong><span>${item ? `${item.common ? '基础词 · ' : ''}${esc(item.phonetic || '')}` : '词库未收录'}</span><button class="dict-play" data-dict-play="${esc(word)}" aria-label="播放读音">▶</button></div>${item ? `<p><span class="pos-badge">${esc(item.pos || '')}</span> ${esc(item.meaning)}</p><small>点击发音 · 再点关闭</small>` : '<p>这个词不在 2607 核心词里，仍可听发音。</p>'}`;
    tip.hidden = false;
    const rect = term.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    tip.style.width = `${width}px`;
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2));
    let top = rect.bottom + 8;
    if (top + 120 > window.innerHeight) top = Math.max(12, rect.top - 120);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.dataset.word = word;
  }

  function hideDictTip() {
    const tip = document.getElementById('dict-tip');
    if (tip) tip.hidden = true;
  }

  function handleAction(element) {
    const action = element.dataset.action;
    if (!action) return;
    if (action === 'dict-play') {
      speak(element.dataset.dictPlay || '');
      return;
    }
    if (action === 'nav') {
      navTo(element.dataset.screen || 'home');
    } else if (action === 'playlist-open') {
      const input = document.getElementById('playlist-url');
      const platform = document.getElementById('playlist-platform');
      openPlaylist(input ? input.value : '', platform ? platform.value : 'auto');
    } else if (action === 'playlist-demo') {
      const found = PLAYLISTS.find((playlist) => playlist.id === element.dataset.id);
      playlistView = found || null; ui.playlistError = ''; ui.playlistLimit = 30; render();
    } else if (action === 'playlist-more') {
      ui.playlistLimit += 30;
      render();
    } else if (action === 'playlist-match') {
      const input = document.getElementById('manual-lyrics');
      ui.manualWords = matchTextToWords(input ? input.value : '');
      render();
    } else if (action === 'start-contrast') {
      startContrastDrill(element.dataset.group);
    } else if (action === 'contrast-more') {
      ui.contrastLimit += 24;
      render();
    } else if (action === 'start-family') {
      startFamilyDrill(element.dataset.family);
    } else if (action === 'start-diagnosis') {
      startDiagnosis();
    } else if (action === 'today-next') {
      if (matchBoard && todayRun) {
        todayRun.stages.push({ stage: 1, total: matchBoard.pairs.length, correct: matchBoard.pairs.length, answered: matchBoard.pairs.length });
        todayRun.correct += matchBoard.pairs.length;
        todayRun.answered += matchBoard.pairs.length;
        matchBoard = null;
      }
      startTodayStage(2);
    } else if (action === 'today-again') {
      startToday();
    } else if (action === 'today-home') {
      todayRun = null;
      navTo('home');
    } else if (action === 'open-custom') {
      screen = 'custom';
      render();
    } else if (action === 'custom-start') {
      startCustomTest();
    } else if (action === 'custom-next') {
      startCustomSession();
    } else if (action === 'start-today') {
      startToday(false);
    } else if (action === 'start-today-heavy') {
      startToday(true);
    } else if (action === 'single-test') {
      startSingle(element.dataset.type, Boolean(document.getElementById('single-endless')?.checked));
    } else if (action === 'start-lookalike-drill') {
      startLookalikeDrill();
    } else if (action === 'start-form-drill') {
      startFormDrill();
    } else if (action === 'song-quiz') {
      startSongQuiz();
    } else if (action === 'start-contrast-match') {
      startContrastMatch();
    } else if (action === 'contrast-match-word') {
      contrastMatchWord(element.dataset.id);
    } else if (action === 'contrast-match-def') {
      contrastMatchDefinition(element.dataset.id);
    } else if (action === 'start-matching') {
      startMatching(element.dataset.mode || 'en-zh');
    } else if (action === 'double-word') {
      matchDoubleWord(element.dataset.id);
    } else if (action === 'double-target') {
      matchDoubleTarget(element.dataset.kind, element.dataset.id);
    } else if (action === 'match-left') {
      matchLeft(element.dataset.id);
    } else if (action === 'match-right') {
      matchRight(element.dataset.id);
    } else if (action === 'matching-exit') {
      exitMatching();
    } else if (action === 'matching-again') {
      startMatching(element.dataset.mode || 'en-zh');
    } else if (action === 'quick-start') {
      startQuick();
    } else if (action === 'quick-rate') {
      quickRate(element.dataset.value);
    } else if (action === 'quick-reveal') {
      if (quick) { quick.showMeaning = !quick.showMeaning; render(); }
    } else if (action === 'quick-exit') {
      quickExit();
    } else if (action === 'sweep-start') {
      startSweep(element.dataset.mode || 'sample');
    } else if (action === 'sweep-choose') {
      sweepChoose(Number(element.dataset.index));
    } else if (action === 'sweep-rate') {
      sweepAnswer(element.dataset.value);
    } else if (action === 'sweep-exit') {
      screen = 'home';
      saveState();
      render();
    } else if (action === 'start') {
      startSession(element.dataset.mode || 'mix', element.dataset.pack || null, { highOnly: element.dataset.high === '1' });
    } else if (action === 'play') {
      const question = currentQuestion();
      if (question) speak(question.audio);
    } else if (action === 'play-slow') {
      const question = currentQuestion();
      if (question) speak(question.audio, { rate: 0.7 });
    } else if (action === 'play-word') {
      const item = INDEX.byId.get(element.dataset.id);
      if (item) speak(item.word);
    } else if (action === 'play-example') {
      playExample(element.dataset.id);
    } else if (action === 'choose') {
      chooseOption(Number(element.dataset.index));
    } else if (action === 'check-dictation') {
      checkDictation();
    } else if (action === 'check-spelling') {
      checkSpelling();
    } else if (action === 'order-add') {
      orderAdd(Number(element.dataset.index));
    } else if (action === 'order-remove') {
      orderRemove(Number(element.dataset.index));
    } else if (action === 'check-order') {
      checkOrder();
    } else if (action === 'clear-order') {
      const question = currentQuestion();
      if (question && session) {
        session.current.orderAnswer = [];
        session.current.orderBank = question.chips.slice();
        render();
      }
    } else if (action === 'pair-word') {
      pairWord(element.dataset.pair);
    } else if (action === 'pair-meaning') {
      pairMeaning(element.dataset.pair);
    } else if (action === 'self-rate') {
      selfRate(element.dataset.value);
    } else if (action === 'session-back') {
      sessionBack();
    } else if (action === 'next') {
      nextQuestion();
    } else if (action === 'exit-session') {
      finishEarly();
    } else if (action === 'open-detail') {
      if (screen !== 'library') detailOrigin = screen;
      detailSong = null;
      if (element.dataset.playlist && element.dataset.song) {
        const playlist = PLAYLISTS.find((entry) => entry.id === element.dataset.playlist);
        const song = playlist && playlist.songs.find((entry) => String(entry.id || entry.mid || entry.title) === element.dataset.song);
        if (playlist && song) detailSong = { playlist, song };
      }
      screen = 'library';
      detailId = element.dataset.id;
      render();
    } else if (action === 'detail') {
      detailId = element.dataset.id;
      render();
    } else if (action === 'close-detail') {
      detailId = null;
      detailSong = null;
      if (detailOrigin !== 'library') {
        const next = detailOrigin;
        detailOrigin = 'library';
        navTo(next);
      } else {
        render();
      }
    } else if (action === 'library-filter') {
      ui.libraryFilter = element.dataset.filter;
      ui.libraryLimit = 80;
      render();
    } else if (action === 'library-more') {
      ui.libraryLimit += 120;
      const list = document.getElementById('library-list');
      if (list) list.innerHTML = renderLibraryListHtml();
    } else if (action === 'mark-known') {
      markWord(element.dataset.id, true);
    } else if (action === 'mark-unknown') {
      markWord(element.dataset.id, false);
    } else if (action === 'test-voice') {
      speak('Listen carefully. The deadline is Friday.', { rate: state.settings.rate });
    } else if (action === 'export-progress') {
      downloadProgress();
    } else if (action === 'import-progress') {
      const input = document.getElementById('import-progress-file');
      if (input) input.click();
    } else if (action === 'make-sync-code') {
      makeSyncCode();
    } else if (action === 'import-sync-code') {
      importSyncCode();
    } else if (action === 'toggle') {
      const key = element.dataset.setting;
      state.settings[key] = !state.settings[key];
      saveState();
      render();
    } else if (action === 'load-demo') {
      if (!window.confirm('演示进度会覆盖当前真实进度。先导出/同步码再继续？')) return;
      state = demoState();
      saveState();
      toast('已载入演示进度；可在设置恢复上一份备份。');
      render();
    } else if (action === 'enable-kokoro') {
      enableKokoro();
    } else if (action === 'disable-kokoro') {
      state.settings.offlineVoice = false;
      saveState();
      toast('已关闭离线语音，回到在线发音。');
      render();
    } else if (action === 'restore-backup') {
      restoreBackup();
    } else if (action === 'reset') {
      if (window.confirm('清空这台浏览器里的全部练习进度？')) {
        state = SRS.createState();
        saveState();
        toast('进度已清空。');
        render();
      }
    }
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'play-word' && target.closest('.word-row') && target.classList.contains('word-play')) {
      event.stopPropagation();
    }
    handleAction(target);
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.id === 'contrast-search') {
      ui.contrastQuery = target.value;
      ui.contrastLimit = 24;
      const list = document.getElementById('contrast-list');
      if (list) {
        const groups = filteredContrastGroups().slice(0, ui.contrastLimit);
        list.innerHTML = groups.map((group) => `<article class="contrast-card"><div class="contrast-card-head"><div><span class="badge badge-muted">${group.coreCount} 个核心词</span><h3>${esc(group.description || group.words.slice(0, 4).map((word) => word.word).join(' / '))}</h3></div><button class="primary small" data-action="start-contrast" data-group="${esc(group.id)}">自测这组</button></div><div class="contrast-words">${group.words.map((word) => { const core = INDEX.byId.get(word.word); return `<button class="contrast-word" data-action="${core ? 'open-detail' : 'play-word'}" data-id="${esc(core ? core.id : word.word)}" ${core ? '' : 'disabled'}><strong>${esc(word.word)}</strong><small>${esc(word.pos || '')}</small><span>${esc(word.definition || word.meaning || '')}</span></button>`; }).join('')}</div></article>`).join('');
      }
      return;
    }
    if (target.id === 'library-search') {
      ui.libraryQuery = target.value;
      ui.libraryLimit = 80;
      const list = document.getElementById('library-list');
      if (list) list.innerHTML = renderLibraryListHtml();
      return;
    }
    if (target.dataset.setting) {
      const key = target.dataset.setting;
      const value = Number(target.value);
      state.settings[key] = value;
      const label = document.getElementById(`${key === 'newPerDay' ? 'new' : key}-value`);
      if (label) label.textContent = key === 'rate' ? `${value.toFixed(2)}×` : key === 'volume' ? `${Math.round(value * 100)}%` : value;
      saveState();
    }
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (target.id === 'voice-select') {
      state.settings.voice = target.value;
      saveState();
    }
    if (target.id === 'import-progress-file' && target.files && target.files[0]) {
      importProgressFile(target.files[0]);
      target.value = '';
    }
  });

  document.addEventListener('pointerover', (event) => {
    const term = event.target.closest && event.target.closest('.dict-term');
    if (term) showDictTip(term);
  });
  document.addEventListener('pointerout', (event) => {
    const term = event.target.closest && event.target.closest('.dict-term');
    if (!term) return;
    const next = event.relatedTarget;
    if (next && next.closest && (next.closest('#dict-tip') || next.closest('.dict-term'))) return;
    hideDictTip();
  });
  document.addEventListener('click', (event) => {
    const term = event.target.closest && event.target.closest('.dict-term');
    if (term) {
      event.preventDefault();
      event.stopPropagation();
      showDictTip(term);
      return;
    }
    if (!event.target.closest || !event.target.closest('#dict-tip')) hideDictTip();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (screen === 'quick') {
      if (event.key === 'Escape') { quickExit(); return; }
      if (event.code === 'Space') { event.preventDefault(); if (quick) { quick.showMeaning = !quick.showMeaning; render(); } return; }
      if (/^[1-3]$/.test(event.key) && quick && !quick.done) { quickRate(['known', 'fuzzy', 'unknown'][Number(event.key) - 1]); }
      return;
    }
    if (screen === 'sweep') {
      if (event.key === 'Escape') {
        screen = 'home';
        render();
        return;
      }
      if (/^[1-3]$/.test(event.key) && state.sweep && !state.sweep.done) {
        sweepAnswer(['known', 'fuzzy', 'unknown'][Number(event.key) - 1]);
      }
      return;
    }
    if (screen !== 'session' || !session || session.done) return;
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
      if (event.key === 'Enter') {
        const question = currentQuestion();
        if (question && question.type === 'spelling') {
          event.preventDefault();
          checkSpelling();
        }
      }
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      const question = currentQuestion();
      if (question) speak(question.audio);
      return;
    }
    if (/^[1-4]$/.test(event.key) && !session.current.answered) {
      chooseOption(Number(event.key) - 1);
      return;
    }
    if (event.key === 'Enter' && session.current.answered) {
      event.preventDefault();
      nextQuestion();
    }
  });

  function burstConfetti(count = 24) {
    if (!state.settings.motion) return;
    const canvas = document.getElementById('confetti');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const ratio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const colors = ['#5eead4', '#a78bfa', '#fb7185', '#fbbf24', '#e2e8f0'];
    const particles = Array.from({ length: count }, () => ({
      x: width / 2 + (Math.random() - 0.5) * 180,
      y: height * 0.28 + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 8,
      vy: -4 - Math.random() * 7,
      size: 3 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));
    let frame = 0;
    function tick() {
      frame += 1;
      ctx.clearRect(0, 0, width, height);
      for (const particle of particles) {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.25;
        particle.life -= 0.018;
        ctx.globalAlpha = Math.max(0, particle.life);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size * 0.6);
      }
      ctx.globalAlpha = 1;
      if (frame < 80) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, width, height);
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener('error', (event) => {
    console.error(event.error || event.message);
  });

  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    setTimeout(refreshVoices, 50);
    setTimeout(refreshVoices, 600);
  }

  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (media.matches) state.settings.motion = false;
  document.body.classList.toggle('reduce-motion', !state.settings.motion);

  render();
})();
