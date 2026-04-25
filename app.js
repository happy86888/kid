// ============ STATE ============
let THEMES = [], PETS = [], CHARACTERS = [];

let state = {
  view: 'map',
  currentLevel: null,
  currentTheme: null,
  currentLevelIdx: 0,
  currentStep: 0,
  speakIdx: 0,
  tempScore: { read: false, speak: 0, quiz: false },
  lastEarned: 0,
  progress: {},
  expandedThemes: {},
  apiKey: '',
  currentChar: null,
  chatHistory: [],
  loadError: null,
  // Flashcards
  flashcards: [],
  flashIdx: 0,
  flashFlipped: false,
  flashThemeId: null,
  // Listening
  listenItems: [],
  listenIdx: 0,
  listenFeedback: null,
  // Spelling
  spellWord: null,
  spellSlots: [],
  spellLetters: [],
  spellThemeId: null,
  // Stats
  totalWordsLearned: 0,
  totalSpoken: 0,
  totalQuizCorrect: 0
};

// ============ STORAGE ============
try {
  const saved = localStorage.getItem('ea-progress-v2');
  if (saved) state.progress = JSON.parse(saved);
  const key = localStorage.getItem('ea-api-key');
  if (key) state.apiKey = key;
  const stats = localStorage.getItem('ea-stats');
  if (stats) {
    const s = JSON.parse(stats);
    state.totalWordsLearned = s.totalWordsLearned || 0;
    state.totalSpoken = s.totalSpoken || 0;
    state.totalQuizCorrect = s.totalQuizCorrect || 0;
  }
} catch(e) {}

function saveProgress() { try { localStorage.setItem('ea-progress-v2', JSON.stringify(state.progress)); } catch(e) {} }
function saveApiKey() { try { localStorage.setItem('ea-api-key', state.apiKey); } catch(e) {} }
function saveStats() {
  try {
    localStorage.setItem('ea-stats', JSON.stringify({
      totalWordsLearned: state.totalWordsLearned,
      totalSpoken: state.totalSpoken,
      totalQuizCorrect: state.totalQuizCorrect
    }));
  } catch(e) {}
}

// ============ HELPERS ============
function levelKey(themeId, idx) { return themeId + '-' + idx; }
function totalStars() { return Object.values(state.progress).reduce((s, l) => s + (l.stars || 0), 0); }
function totalCompleted() { return Object.values(state.progress).filter(p => p.completed).length; }
function totalLevels() { return THEMES.reduce((s, t) => s + t.levels.length, 0); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function shuffle(arr) { const a = [...arr]; for (let i = a.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; }

// ============ AUDIO (TTS + simple sound effects) ============
function speak(text, rate) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate || 0.9;
  const voices = window.speechSynthesis.getVoices();
  const enVoice = voices.find(v => v.lang.startsWith('en') && v.name.toLowerCase().includes('google'))
    || voices.find(v => v.lang === 'en-US')
    || voices.find(v => v.lang.startsWith('en'));
  if (enVoice) u.voice = enVoice;
  window.speechSynthesis.speak(u);
}
if ('speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

// Web Audio API 簡易音效
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
  return audioCtx;
}
function playTone(freq, duration, type) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.value = 0.15;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.stop(ctx.currentTime + duration);
}
function sfxCorrect() { playTone(523, 0.1); setTimeout(() => playTone(784, 0.2), 100); }
function sfxWrong() { playTone(220, 0.3, 'sawtooth'); }
function sfxClick() { playTone(800, 0.05); }
function sfxStar() { playTone(659, 0.1); setTimeout(() => playTone(784, 0.1), 80); setTimeout(() => playTone(988, 0.2), 160); }

// ============ CONFETTI ============
function fireConfetti() {
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const colors = ['#F09595','#FAC775','#97C459','#85B7EB','#AFA9EC','#E24B4A','#5DCAA5'];
  const particles = [];
  for (let i = 0; i < 80; i++) {
    particles.push({
      x: canvas.width/2, y: canvas.height/3,
      vx: (Math.random()-0.5)*15, vy: Math.random()*-15-5,
      size: Math.random()*8+4, color: colors[Math.floor(Math.random()*colors.length)],
      rot: Math.random()*Math.PI*2, vrot: (Math.random()-0.5)*0.3, life: 1
    });
  }
  let frame = 0;
  function tick() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.4; p.rot += p.vrot;
      p.life -= 0.012;
      if (p.life > 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size);
        ctx.restore();
      }
    });
    frame++;
    if (frame < 120) requestAnimationFrame(tick);
    else canvas.remove();
  }
  tick();
}

// ============ RENDER ============
function render() {
  const app = document.getElementById('app');
  if (state.loadError) {
    app.innerHTML = '<div class="error-banner">⚠️ ' + state.loadError + '</div>';
    return;
  }
  let html = renderHeader() + renderNav();
  switch (state.view) {
    case 'map': html += renderMap(); break;
    case 'level': html += renderLevel(); break;
    case 'reward': html += renderReward(); break;
    case 'chat': html += renderChatMenu(); break;
    case 'chatActive': html += renderChat(); break;
    case 'flashHome': html += renderFlashHome(); break;
    case 'flash': html += renderFlash(); break;
    case 'listenHome': html += renderListenHome(); break;
    case 'listen': html += renderListen(); break;
    case 'spellHome': html += renderSpellHome(); break;
    case 'spell': html += renderSpell(); break;
    case 'stats': html += renderStats(); break;
  }
  app.innerHTML = html;
  attachHandlers();
}

function renderHeader() {
  return '<div class="header">' +
    '<h1 class="title">🗺️ English Adventure</h1>' +
    '<div class="stats">' +
      '<div class="stat-pill" id="stat-stars">⭐ ' + totalStars() + '</div>' +
      '<div class="stat-pill">🏆 ' + totalCompleted() + '/' + totalLevels() + '</div>' +
    '</div></div>';
}

function renderNav() {
  const subViews = ['level','reward','chatActive','flash','listen','spell'];
  if (subViews.includes(state.view)) return '';
  const tab = (id, icon, label) =>
    '<button class="nav-tab ' + (state.view === id || (id === 'flashHome' && state.view === 'flashHome') ? 'active' : '') + '" data-nav="' + id + '">' + icon + ' ' + label + '</button>';
  return '<div class="nav-tabs">' +
    tab('map','🗺️','闖關') +
    tab('flashHome','📇','單字卡') +
    tab('listenHome','👂','聽力') +
    tab('spellHome','🔤','拼字') +
    tab('chat','💬','AI對話') +
    tab('stats','📊','統計') +
  '</div>';
}

// ============ MAP ============
function renderMap() {
  let prevDone = true;
  let html = '';
  THEMES.forEach((theme, tIdx) => {
    const expanded = state.expandedThemes[theme.id];
    const themeCompleted = theme.levels.filter((_, i) => {
      const p = state.progress[levelKey(theme.id, i)];
      return p && p.completed;
    }).length;
    const pct = Math.round(themeCompleted / theme.levels.length * 100);

    let levelsHtml = '';
    theme.levels.forEach((lvl, idx) => {
      const key = levelKey(theme.id, idx);
      const prog = state.progress[key] || {};
      const locked = !prevDone;
      const stars = prog.stars || 0;
      const starDisplay = locked ? '' : (stars > 0 ? '⭐'.repeat(stars) + '☆'.repeat(3-stars) : '☆☆☆');
      levelsHtml += '<div class="island ' + (locked ? 'locked' : '') + ' ' + (prog.completed ? 'completed' : '') + '"' +
        ' data-theme="' + theme.id + '" data-idx="' + idx + '">' +
        '<div class="island-icon">' + (locked ? '🔒' : lvl.icon) + '</div>' +
        '<div class="island-num">' + (tIdx + 1) + '-' + (idx + 1) + '</div>' +
        '<div class="island-stars">' + starDisplay + '</div>' +
      '</div>';
      prevDone = !!prog.completed;
    });

    html += '<div class="theme-section">' +
      '<div class="theme-header" data-theme-toggle="' + theme.id + '">' +
        '<div class="theme-title">' + theme.name + '</div>' +
        '<div class="theme-meta">' +
          '<div class="theme-bar"><div class="theme-bar-fill" style="width:' + pct + '%"></div></div>' +
          '<span>' + themeCompleted + '/' + theme.levels.length + '</span>' +
          '<span>' + (expanded ? '▼' : '▶') + '</span>' +
        '</div>' +
      '</div>' +
      (expanded ? '<div class="levels-grid">' + levelsHtml + '</div>' : '') +
    '</div>';
  });

  // Pets
  const stars = totalStars();
  let petsHtml = '';
  PETS.forEach(p => {
    const unlocked = stars >= p.stars;
    petsHtml += '<div class="pet ' + (unlocked ? 'unlocked' : 'locked') + '">' +
      '<span class="pet-icon">' + (unlocked ? p.icon : '❓') + '</span>' +
      '<span class="pet-name">' + p.name + '</span><br>' +
      '<span class="small-text">' + p.stars + '⭐</span>' +
    '</div>';
  });
  html += '<div class="pets-section">' +
    '<div style="font-weight:700; font-size:16px;">🎁 我的寵物收藏</div>' +
    '<div class="small-text" style="margin-top:4px;">收集星星解鎖寵物！</div>' +
    '<div class="pets-grid">' + petsHtml + '</div>' +
  '</div>';
  return html;
}

// ============ LEVEL ============
function renderLevel() {
  const lvl = state.currentLevel;
  const theme = THEMES.find(t => t.id === state.currentTheme);
  const useChinese = theme.useChinese;
  const tabs = useChinese
    ? ['📖 讀故事', '🎤 跟著念', '🎯 小測驗']
    : ['📖 Read', '🎤 Speak', '🎯 Quiz'];
  const tabsHtml = tabs.map((t, i) => {
    let cls = '';
    if (i === state.currentStep) cls = 'active';
    else if (i < state.currentStep) cls = 'done';
    return '<div class="step-tab ' + cls + '">' + t + '</div>';
  }).join('');

  let body = '';
  if (state.currentStep === 0) body = renderRead(lvl, useChinese);
  else if (state.currentStep === 1) body = renderSpeak(lvl, useChinese);
  else if (state.currentStep === 2) body = renderQuiz(lvl, useChinese);

  const titleDisplay = lvl.titleCn && useChinese
    ? lvl.title + ' <span class="small-text">(' + lvl.titleCn + ')</span>'
    : lvl.title;

  return '<div class="screen">' +
    '<button class="back-btn" id="back-btn">← ' + (useChinese ? '回地圖' : 'Back to map') + '</button>' +
    '<div class="level-header">' +
      '<div class="level-icon">' + lvl.icon + '</div>' +
      '<div class="level-name">' + titleDisplay + '</div>' +
    '</div>' +
    '<div class="step-tabs">' + tabsHtml + '</div>' +
    body +
  '</div>';
}

function renderRead(lvl, useChinese) {
  const storyHtml = lvl.story.map((sentence, sIdx) => {
    const words = sentence.split(' ').map(w =>
      '<span class="word" data-word="' + w.replace(/[.,!?]/g,'') + '">' + w + '</span>'
    ).join(' ');
    return '<div style="margin-bottom:6px;">' + words + ' <button class="btn btn-secondary btn-small" data-sentence-idx="' + sIdx + '">🔊</button></div>';
  }).join('');
  return '<div class="hint">' + (useChinese ? '點任何單字聽發音 · 點 🔊 聽整句' : 'Tap any word to hear it · tap 🔊 to hear the sentence') + '</div>' +
    '<div class="story-box">' + storyHtml + '</div>' +
    '<div class="controls">' +
      '<button class="btn btn-secondary" id="read-all">🔊 ' + (useChinese ? '念整篇' : 'Read all') + '</button>' +
      '<button class="btn btn-success" id="read-done">' + (useChinese ? '看完了，下一步' : 'Done, next step') + ' →</button>' +
    '</div>';
}

function renderSpeak(lvl, useChinese) {
  const sentence = lvl.story[state.speakIdx];
  const total = lvl.story.length;
  const supported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  return '<div class="hint">' + (useChinese ? '跟著念這個句子 · 第 ' + (state.speakIdx + 1) + ' / ' + total + ' 句' : 'Repeat · ' + (state.speakIdx + 1) + ' / ' + total) + '</div>' +
    '<div class="speak-box">' +
      '<div class="target-sentence">' + sentence + '</div>' +
      '<button class="btn btn-secondary btn-small" id="listen-btn">🔊 ' + (useChinese ? '聽範例' : 'Listen') + '</button>' +
      (supported ? '<button class="mic-btn" id="mic-btn">🎤</button>' : '<div class="hint">' + (useChinese ? '此瀏覽器不支援錄音' : 'Recording not supported') + '</div>') +
      '<div id="speak-result"></div>' +
    '</div>' +
    '<div class="controls"><button class="btn btn-secondary" id="skip">' + (useChinese ? '我念好了' : 'Done') + ' →</button></div>';
}

function renderQuiz(lvl, useChinese) {
  const q = lvl.quiz;
  const qDisplay = useChinese && q.qCn ? q.q + '<br><span class="small-text">' + q.qCn + '</span>' : q.q;
  const opts = q.options.map((o, i) => '<button class="option" data-idx="' + i + '">' + o + '</button>').join('');
  return '<div class="quiz-q">' + qDisplay + '</div>' +
    '<div class="options">' + opts + '</div>' +
    '<div id="quiz-feedback" style="text-align:center; margin-top:14px; min-height:24px; font-weight:600;"></div>';
}

function renderReward() {
  const stars = state.lastEarned;
  const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const messages = ['不錯喔！繼續加油 💪', '很棒！表現很好 🎉', '太厲害了！滿星過關 🌟'];
  const total = totalStars();
  let unlock = '';
  PETS.forEach(p => {
    if (total >= p.stars && total - stars < p.stars) {
      unlock = '<div class="unlock-banner">🎉 解鎖新寵物：' + p.icon + ' ' + p.name + '！</div>';
    }
  });
  return '<div class="screen"><div class="reward">' +
    '<div class="reward-icon">' + state.currentLevel.icon + '</div>' +
    '<div class="reward-title">' + messages[stars-1] + '</div>' +
    '<div class="reward-stars">' + starStr + '</div>' +
    '<div class="small-text">關卡完成 · 累積 ' + total + ' ⭐</div>' +
    unlock +
    '<div style="margin-top:24px; display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">' +
      '<button class="btn btn-secondary" id="back-map">回地圖</button>' +
      '<button class="btn" id="next-level">下一關 →</button>' +
    '</div>' +
  '</div></div>';
}

// ============ FLASHCARDS ============
function renderFlashHome() {
  const themes = THEMES.map(t => {
    const wordCount = t.levels.reduce((s, l) => s + (l.vocab||[]).length, 0);
    return '<div class="feature-card" data-flash-theme="' + t.id + '">' +
      '<div class="feature-icon">' + t.name.split(' ')[0] + '</div>' +
      '<div class="feature-title">' + t.name.split(' ').slice(1).join(' ') + '</div>' +
      '<div class="feature-desc">' + wordCount + ' 個單字</div>' +
    '</div>';
  }).join('');
  return '<div class="screen">' +
    '<h2 style="margin-bottom:8px;">📇 單字卡練習</h2>' +
    '<div class="hint" style="text-align:left;">選一個主題，翻牌學單字。點卡片翻面，再點 🔊 聽發音。</div>' +
    '<div class="feature-grid">' + themes + '</div>' +
    '<div class="feature-card" data-flash-theme="all" style="margin-top:8px;">' +
      '<div class="feature-icon">🌈</div>' +
      '<div class="feature-title">混合所有主題</div>' +
      '<div class="feature-desc">隨機抽考</div>' +
    '</div>' +
  '</div>';
}

function startFlashcards(themeId) {
  let words = [];
  if (themeId === 'all') {
    THEMES.forEach(t => t.levels.forEach(l => (l.vocab||[]).forEach(v => words.push(v))));
  } else {
    const t = THEMES.find(x => x.id === themeId);
    t.levels.forEach(l => (l.vocab||[]).forEach(v => words.push(v)));
  }
  state.flashcards = shuffle(words);
  state.flashIdx = 0;
  state.flashFlipped = false;
  state.flashThemeId = themeId;
  state.view = 'flash';
  render();
  setTimeout(() => speak(state.flashcards[0][0], 0.85), 300);
}

function renderFlash() {
  const card = state.flashcards[state.flashIdx];
  if (!card) return '<div class="screen">No cards</div>';
  return '<div class="screen flashcard-screen">' +
    '<button class="back-btn" id="back-flashhome">← 換主題</button>' +
    '<div class="flashcard-header">' +
      '<div class="flashcard-progress">' + (state.flashIdx + 1) + ' / ' + state.flashcards.length + '</div>' +
      '<button class="btn btn-secondary btn-small" id="flash-shuffle">🔀 重新洗牌</button>' +
    '</div>' +
    '<div class="flashcard ' + (state.flashFlipped ? 'flipped' : '') + '" id="flashcard">' +
      (state.flashFlipped
        ? '<div class="flashcard-cn">' + card[1] + '</div><div class="flashcard-en" style="margin-top:16px;">' + card[0] + '</div>'
        : '<div class="flashcard-en">' + card[0] + '</div>') +
      '<div class="flashcard-hint">' + (state.flashFlipped ? '點卡片再翻回去' : '點卡片看中文') + '</div>' +
    '</div>' +
    '<div class="flashcard-controls">' +
      '<button class="btn btn-secondary" id="flash-prev">← 上一張</button>' +
      '<button class="btn" id="flash-speak">🔊 聽發音</button>' +
      '<button class="btn btn-success" id="flash-next">下一張 →</button>' +
    '</div>' +
  '</div>';
}

// ============ LISTENING TEST ============
function renderListenHome() {
  return '<div class="screen">' +
    '<h2 style="margin-bottom:8px;">👂 聽力測驗</h2>' +
    '<div class="hint" style="text-align:left;">系統會念一個英文單字，你選出對應的中文意思。</div>' +
    '<div class="feature-grid">' +
      '<div class="feature-card" data-listen-len="10"><div class="feature-icon">🥉</div><div class="feature-title">短測驗</div><div class="feature-desc">10 題 · 暖身</div></div>' +
      '<div class="feature-card" data-listen-len="20"><div class="feature-icon">🥈</div><div class="feature-title">中測驗</div><div class="feature-desc">20 題 · 練功</div></div>' +
      '<div class="feature-card" data-listen-len="30"><div class="feature-icon">🥇</div><div class="feature-title">長測驗</div><div class="feature-desc">30 題 · 挑戰</div></div>' +
    '</div>' +
  '</div>';
}

function startListening(count) {
  const all = [];
  THEMES.forEach(t => t.levels.forEach(l => (l.vocab||[]).forEach(v => all.push(v))));
  const items = shuffle(all).slice(0, count).map(correct => {
    const others = shuffle(all.filter(w => w[1] !== correct[1])).slice(0, 3);
    const opts = shuffle([correct, ...others]);
    return { word: correct[0], correctCn: correct[1], options: opts.map(o => o[1]) };
  });
  state.listenItems = items;
  state.listenIdx = 0;
  state.listenFeedback = null;
  state.listenScore = 0;
  state.view = 'listen';
  render();
  setTimeout(() => speak(items[0].word, 0.85), 400);
}

function renderListen() {
  if (state.listenIdx >= state.listenItems.length) {
    return '<div class="screen reward">' +
      '<div class="reward-icon">🎯</div>' +
      '<div class="reward-title">測驗完成！</div>' +
      '<div style="font-size:24px; font-weight:700; margin:16px;">' + state.listenScore + ' / ' + state.listenItems.length + ' 題答對</div>' +
      '<div style="margin-top:24px;"><button class="btn" id="back-listenhome">回聽力測驗</button></div>' +
    '</div>';
  }
  const item = state.listenItems[state.listenIdx];
  const opts = item.options.map(o => '<button class="option" data-listen-opt="' + escapeHtml(o) + '">' + o + '</button>').join('');
  return '<div class="screen">' +
    '<button class="back-btn" id="back-listenhome">← 結束</button>' +
    '<div class="hint">第 ' + (state.listenIdx + 1) + ' / ' + state.listenItems.length + ' 題 · 答對 ' + state.listenScore + ' 題</div>' +
    '<div class="listen-test">' +
      '<button class="listen-play-btn" id="listen-replay">🔊</button>' +
      '<div class="listen-q">點喇叭再聽一次，選出對應的中文意思</div>' +
    '</div>' +
    '<div class="options">' + opts + '</div>' +
    (state.listenFeedback ? '<div class="result ' + state.listenFeedback.type + '" style="margin-top:14px;">' + state.listenFeedback.text + '</div>' : '') +
  '</div>';
}

// ============ SPELLING ============
function renderSpellHome() {
  return '<div class="screen">' +
    '<h2 style="margin-bottom:8px;">🔤 拼字遊戲</h2>' +
    '<div class="hint" style="text-align:left;">看中文意思跟圖示，把字母按順序排出英文單字。</div>' +
    '<div class="feature-grid">' + THEMES.map(t => {
      const count = t.levels.reduce((s, l) => s + (l.vocab||[]).filter(v => v[0].length <= 8 && !v[0].includes(' ')).length, 0);
      return '<div class="feature-card" data-spell-theme="' + t.id + '">' +
        '<div class="feature-icon">' + t.name.split(' ')[0] + '</div>' +
        '<div class="feature-title">' + t.name.split(' ').slice(1).join(' ') + '</div>' +
        '<div class="feature-desc">' + count + ' 個短單字</div>' +
      '</div>';
    }).join('') + '</div>' +
  '</div>';
}

function startSpelling(themeId) {
  state.spellThemeId = themeId;
  state.spellWordsLeft = [];
  const t = THEMES.find(x => x.id === themeId);
  t.levels.forEach(l => (l.vocab||[]).forEach(v => {
    if (v[0].length <= 8 && !v[0].includes(' ')) state.spellWordsLeft.push(v);
  }));
  state.spellWordsLeft = shuffle(state.spellWordsLeft);
  nextSpellWord();
}

function nextSpellWord() {
  if (state.spellWordsLeft.length === 0) {
    startSpelling(state.spellThemeId);
    return;
  }
  const v = state.spellWordsLeft.shift();
  const word = v[0];
  state.spellWord = { en: word, cn: v[1] };
  state.spellSlots = new Array(word.length).fill('');
  // Letters: word's letters + 2-3 random distractors
  const distractors = [];
  const allLetters = 'abcdefghijklmnopqrstuvwxyz';
  while (distractors.length < Math.min(3, 12 - word.length)) {
    const l = allLetters[Math.floor(Math.random()*26)];
    distractors.push(l);
  }
  state.spellLetters = shuffle([...word.toLowerCase().split(''), ...distractors]).map((l, i) => ({ letter: l, used: false, id: i }));
  state.view = 'spell';
  render();
  setTimeout(() => speak(word, 0.8), 300);
}

function renderSpell() {
  if (!state.spellWord) return '<div class="screen">No word</div>';
  const slotsHtml = state.spellSlots.map((s, i) =>
    '<div class="spell-slot ' + (s ? 'filled' : '') + '" data-slot="' + i + '">' + (s || '') + '</div>'
  ).join('');
  const lettersHtml = state.spellLetters.map(l =>
    '<button class="spell-letter" data-letter-id="' + l.id + '" ' + (l.used ? 'disabled' : '') + '>' + l.letter.toUpperCase() + '</button>'
  ).join('');
  // Find an icon from levels matching this word
  let icon = '✨';
  THEMES.forEach(t => t.levels.forEach(l => {
    if ((l.vocab||[]).some(v => v[0] === state.spellWord.en)) icon = l.icon;
  }));
  return '<div class="screen">' +
    '<button class="back-btn" id="back-spellhome">← 換主題</button>' +
    '<div class="spell-screen">' +
      '<div class="spell-icon">' + icon + '</div>' +
      '<div class="spell-cn">' + state.spellWord.cn + '</div>' +
      '<div class="spell-clue">點字母排出英文單字</div>' +
      '<div class="spell-slots">' + slotsHtml + '</div>' +
      '<div class="spell-letters">' + lettersHtml + '</div>' +
      '<div style="text-align:center; margin-top:18px;">' +
        '<button class="btn btn-secondary btn-small" id="spell-listen">🔊 再聽一次</button> ' +
        '<button class="btn btn-secondary btn-small" id="spell-clear">🔄 清除重來</button> ' +
        '<button class="btn btn-small" id="spell-skip">下一個 →</button>' +
      '</div>' +
      '<div id="spell-feedback" style="text-align:center; min-height:30px; margin-top:14px; font-weight:600;"></div>' +
    '</div>' +
  '</div>';
}

// ============ STATS ============
function renderStats() {
  let totalVocab = 0;
  THEMES.forEach(t => t.levels.forEach(l => totalVocab += (l.vocab||[]).length));
  const themeStats = THEMES.map(t => {
    const done = t.levels.filter((_, i) => state.progress[levelKey(t.id,i)] && state.progress[levelKey(t.id,i)].completed).length;
    const pct = Math.round(done / t.levels.length * 100);
    return { name: t.name, done, total: t.levels.length, pct };
  });
  return '<div class="screen stats-screen">' +
    '<h2 style="margin-bottom:16px;">📊 學習統計</h2>' +
    '<div class="stats-grid">' +
      '<div class="stats-card"><div class="stats-card-num">' + totalCompleted() + '</div><div class="stats-card-label">完成關卡</div></div>' +
      '<div class="stats-card"><div class="stats-card-num">' + totalStars() + '</div><div class="stats-card-label">獲得星星</div></div>' +
      '<div class="stats-card"><div class="stats-card-num">' + state.totalSpoken + '</div><div class="stats-card-label">朗讀次數</div></div>' +
      '<div class="stats-card"><div class="stats-card-num">' + state.totalQuizCorrect + '</div><div class="stats-card-label">答對題數</div></div>' +
    '</div>' +
    '<h3 style="margin:8px 0;">各主題進度</h3>' +
    '<div class="stats-bars">' +
      themeStats.map(s => '<div class="stats-bar-row">' +
        '<div class="stats-bar-label">' + s.name + '</div>' +
        '<div class="stats-bar-bar"><div class="stats-bar-fill" style="width:' + s.pct + '%"></div></div>' +
        '<div class="stats-bar-num">' + s.done + '/' + s.total + '</div>' +
      '</div>').join('') +
    '</div>' +
    '<div style="margin-top:20px; padding:14px; background:#FEF3E2; border-radius:14px; font-size:13px; color:#5F5E5A; line-height:1.7;">' +
      '💡 共 <b>' + totalLevels() + '</b> 關、<b>' + totalVocab + '</b> 個單字可以學。<br>' +
      '繼續加油，每天玩 1-2 關，三個月就能讀完所有故事！' +
    '</div>' +
    '<div style="text-align:center; margin-top:20px;">' +
      '<button class="btn btn-secondary btn-small" id="stats-reset">🗑️ 重置所有進度</button>' +
    '</div>' +
  '</div>';
}

// ============ CHAT ============
function renderChatMenu() {
  const charsHtml = CHARACTERS.map(c => '<div class="character-card" data-char="' + c.id + '">' +
    '<div class="character-icon">' + c.icon + '</div>' +
    '<div class="character-name">' + c.name + '</div>' +
    '<div class="character-desc">' + c.desc + '</div>' +
  '</div>').join('');
  return '<div class="chat-screen">' +
    '<div class="api-setup">' +
      '<div style="font-weight:700; margin-bottom:6px;">🔑 API 金鑰設定</div>' +
      '<input type="password" id="api-key-input" placeholder="貼上你的 Anthropic API key (sk-ant-...)" value="' + escapeHtml(state.apiKey) + '">' +
      '<button class="btn btn-small" id="save-key">儲存</button>' +
      '<div class="api-setup-help">' +
        '• 金鑰只存在這台電腦的瀏覽器，不會傳到其他地方<br>' +
        '• 沒有金鑰？到 <a href="https://console.anthropic.com" target="_blank">console.anthropic.com</a> 註冊取得<br>' +
        '• 用的是 Claude Haiku 模型，便宜又快' +
      '</div>' +
    '</div>' +
    '<h3 style="margin-top:20px;">選一個朋友來聊天 Choose a friend</h3>' +
    '<div class="character-grid">' + charsHtml + '</div>' +
  '</div>';
}

function getGreeting(charId) {
  const greetings = {
    leo: 'Hi! I am Leo. What is your name?',
    mimi: 'Hi! I am Mimi. How are you today?',
    rex: 'Hi! I am Rex. Want to hear a joke?',
    speedy: 'Vroom vroom! I am Speedy! Do you like fast cars?'
  };
  return greetings[charId] || 'Hi!';
}

function renderChat() {
  const char = state.currentChar;
  const supported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  let msgsHtml = state.chatHistory.map((m, i) => {
    if (m.role === 'user') return '<div class="msg-row user"><div class="msg user">' + escapeHtml(m.content) + '</div></div>';
    return '<div class="msg-row"><div class="msg ai">' + escapeHtml(m.content) + '</div><button class="msg-speak" data-msg-idx="' + i + '" title="再聽一次">🔊</button></div>';
  }).join('');
  if (state.chatHistory.length === 0) {
    const greeting = getGreeting(char.id);
    msgsHtml = '<div class="msg-row"><div class="msg ai">' + greeting + '</div><button class="msg-speak" data-greet="1" title="再聽一次">🔊</button></div>';
  }
  return '<div class="chat-screen">' +
    '<button class="back-btn" id="back-chat-menu">← 換朋友</button>' +
    '<div style="text-align:center; margin-bottom:12px;">' +
      '<div style="font-size:48px; animation: bobble 2s infinite;">' + char.icon + '</div>' +
      '<div style="font-weight:700; font-size:17px;">' + char.name + '</div>' +
    '</div>' +
    '<div class="chat-window" id="chat-window">' + msgsHtml + '</div>' +
    '<div class="chat-input-row">' +
      '<input type="text" class="chat-input" id="chat-input" placeholder="Type in English... (用英文打字)" autocomplete="off">' +
      (supported ? '<button class="chat-mic" id="chat-mic" title="按麥克風用說的">🎤</button>' : '') +
      '<button class="btn" id="chat-send">Send</button>' +
    '</div>' +
    '<div class="hint" style="text-align:left; margin-top:8px;">💡 試著用英文跟 ' + char.name + ' 聊天！可以打字或按麥克風說話 · 點 🔊 再聽一次</div>' +
  '</div>';
}

// ============ HANDLERS ============
function attachHandlers() {
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => { state.view = el.dataset.nav; render(); });
  });
  document.querySelectorAll('[data-theme-toggle]').forEach(el => {
    el.addEventListener('click', () => {
      state.expandedThemes[el.dataset.themeToggle] = !state.expandedThemes[el.dataset.themeToggle];
      render();
    });
  });
  document.querySelectorAll('.island:not(.locked)').forEach(el => {
    el.addEventListener('click', () => {
      sfxClick();
      const tId = el.dataset.theme, idx = parseInt(el.dataset.idx);
      const theme = THEMES.find(t => t.id === tId);
      state.currentTheme = tId;
      state.currentLevel = theme.levels[idx];
      state.currentLevelIdx = idx;
      state.currentStep = 0; state.speakIdx = 0;
      state.tempScore = { read: false, speak: 0, quiz: false };
      state.view = 'level'; render();
    });
  });

  // Level back
  const back = document.getElementById('back-btn');
  if (back) back.addEventListener('click', () => { state.view = 'map'; render(); });

  // Read step
  if (state.view === 'level' && state.currentStep === 0) {
    document.querySelectorAll('.word').forEach(w => {
      w.addEventListener('click', () => speak(w.dataset.word, 0.85));
    });
    document.querySelectorAll('[data-sentence-idx]').forEach(b => {
      b.addEventListener('click', e => {
        e.stopPropagation();
        speak(state.currentLevel.story[parseInt(b.dataset.sentenceIdx)], 0.9);
      });
    });
    const all = document.getElementById('read-all');
    if (all) all.addEventListener('click', () => speak(state.currentLevel.story.join(' '), 0.85));
    const done = document.getElementById('read-done');
    if (done) done.addEventListener('click', () => {
      state.tempScore.read = true;
      state.currentStep = 1; state.speakIdx = 0;
      // Track vocab learned (count first time seeing this level)
      if (!state.progress[levelKey(state.currentTheme, state.currentLevelIdx)]) {
        state.totalWordsLearned += (state.currentLevel.vocab || []).length;
        saveStats();
      }
      render();
    });
  }

  // Speak step
  if (state.view === 'level' && state.currentStep === 1) {
    const listen = document.getElementById('listen-btn');
    if (listen) listen.addEventListener('click', () => speak(state.currentLevel.story[state.speakIdx], 0.85));
    const mic = document.getElementById('mic-btn');
    if (mic) mic.addEventListener('click', startRecognition);
    const skip = document.getElementById('skip');
    if (skip) skip.addEventListener('click', nextSpeak);
  }

  // Quiz step
  if (state.view === 'level' && state.currentStep === 2) {
    document.querySelectorAll('.option').forEach(opt => {
      opt.addEventListener('click', () => {
        if (opt.classList.contains('disabled')) return;
        const idx = parseInt(opt.dataset.idx);
        const correct = state.currentLevel.quiz.answer;
        document.querySelectorAll('.option').forEach(o => o.classList.add('disabled'));
        if (idx === correct) {
          opt.classList.add('correct');
          state.tempScore.quiz = true;
          state.totalQuizCorrect++; saveStats();
          sfxCorrect();
          document.getElementById('quiz-feedback').innerHTML = '<span style="color:#3B6D11;">✨ 答對了！</span>';
          setTimeout(finishLevel, 1200);
        } else {
          opt.classList.add('wrong');
          document.querySelectorAll('.option')[correct].classList.add('correct');
          sfxWrong();
          document.getElementById('quiz-feedback').innerHTML = '<span style="color:#A32D2D;">再加油，正確答案已標示</span>';
          setTimeout(finishLevel, 1800);
        }
      });
    });
  }

  // Reward
  const backMap = document.getElementById('back-map');
  if (backMap) backMap.addEventListener('click', () => { state.view = 'map'; render(); });
  const nextLevel = document.getElementById('next-level');
  if (nextLevel) nextLevel.addEventListener('click', () => {
    const theme = THEMES.find(t => t.id === state.currentTheme);
    if (state.currentLevelIdx + 1 < theme.levels.length) {
      state.currentLevelIdx++;
      state.currentLevel = theme.levels[state.currentLevelIdx];
      state.currentStep = 0; state.speakIdx = 0;
      state.tempScore = { read: false, speak: 0, quiz: false };
      state.view = 'level';
    } else {
      state.view = 'map';
    }
    render();
  });

  // Chat menu
  const saveKey = document.getElementById('save-key');
  if (saveKey) saveKey.addEventListener('click', () => {
    state.apiKey = document.getElementById('api-key-input').value.trim();
    saveApiKey();
    alert('✓ 金鑰已儲存');
  });
  document.querySelectorAll('[data-char]').forEach(el => {
    el.addEventListener('click', () => {
      if (!state.apiKey) { alert('請先輸入並儲存 API 金鑰'); return; }
      state.currentChar = CHARACTERS.find(c => c.id === el.dataset.char);
      state.chatHistory = [];
      state.view = 'chatActive';
      render();
      setTimeout(() => speak(getGreeting(state.currentChar.id), 0.9), 300);
    });
  });
  const backChat = document.getElementById('back-chat-menu');
  if (backChat) backChat.addEventListener('click', () => {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    state.view = 'chat'; render();
  });
  const sendBtn = document.getElementById('chat-send');
  if (sendBtn) sendBtn.addEventListener('click', sendChat);
  const chatInput = document.getElementById('chat-input');
  if (chatInput) chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
  const chatMic = document.getElementById('chat-mic');
  if (chatMic) chatMic.addEventListener('click', startChatRecognition);
  document.querySelectorAll('[data-msg-idx]').forEach(b => {
    b.addEventListener('click', () => {
      const msg = state.chatHistory[parseInt(b.dataset.msgIdx)];
      if (msg) speak(msg.content, 0.9);
    });
  });
  document.querySelectorAll('[data-greet]').forEach(b => {
    b.addEventListener('click', () => speak(getGreeting(state.currentChar.id), 0.9));
  });

  // Flashcards
  document.querySelectorAll('[data-flash-theme]').forEach(el => {
    el.addEventListener('click', () => { sfxClick(); startFlashcards(el.dataset.flashTheme); });
  });
  const backFlashHome = document.getElementById('back-flashhome');
  if (backFlashHome) backFlashHome.addEventListener('click', () => { state.view = 'flashHome'; render(); });
  const flashcard = document.getElementById('flashcard');
  if (flashcard) flashcard.addEventListener('click', () => {
    state.flashFlipped = !state.flashFlipped; render();
  });
  const flashPrev = document.getElementById('flash-prev');
  if (flashPrev) flashPrev.addEventListener('click', () => {
    state.flashIdx = Math.max(0, state.flashIdx - 1);
    state.flashFlipped = false;
    render();
    setTimeout(() => speak(state.flashcards[state.flashIdx][0], 0.85), 200);
  });
  const flashNext = document.getElementById('flash-next');
  if (flashNext) flashNext.addEventListener('click', () => {
    state.flashIdx = Math.min(state.flashcards.length - 1, state.flashIdx + 1);
    state.flashFlipped = false;
    render();
    setTimeout(() => speak(state.flashcards[state.flashIdx][0], 0.85), 200);
  });
  const flashSpeak = document.getElementById('flash-speak');
  if (flashSpeak) flashSpeak.addEventListener('click', () => speak(state.flashcards[state.flashIdx][0], 0.85));
  const flashShuffle = document.getElementById('flash-shuffle');
  if (flashShuffle) flashShuffle.addEventListener('click', () => {
    state.flashcards = shuffle(state.flashcards);
    state.flashIdx = 0;
    state.flashFlipped = false;
    render();
  });

  // Listening
  document.querySelectorAll('[data-listen-len]').forEach(el => {
    el.addEventListener('click', () => { sfxClick(); startListening(parseInt(el.dataset.listenLen)); });
  });
  const backListenHome = document.getElementById('back-listenhome');
  if (backListenHome) backListenHome.addEventListener('click', () => { state.view = 'listenHome'; render(); });
  const listenReplay = document.getElementById('listen-replay');
  if (listenReplay) listenReplay.addEventListener('click', () => speak(state.listenItems[state.listenIdx].word, 0.85));
  document.querySelectorAll('[data-listen-opt]').forEach(b => {
    b.addEventListener('click', () => {
      const item = state.listenItems[state.listenIdx];
      const chosen = b.dataset.listenOpt;
      if (chosen === item.correctCn) {
        b.classList.add('correct');
        state.listenScore++;
        sfxCorrect();
        state.listenFeedback = { type: 'good', text: '✨ 答對了！「' + item.word + '」 = ' + item.correctCn };
      } else {
        b.classList.add('wrong');
        document.querySelectorAll('[data-listen-opt]').forEach(x => {
          if (x.dataset.listenOpt === item.correctCn) x.classList.add('correct');
        });
        sfxWrong();
        state.listenFeedback = { type: 'try', text: '正確答案：「' + item.word + '」 = ' + item.correctCn };
      }
      document.querySelectorAll('[data-listen-opt]').forEach(x => x.classList.add('disabled'));
      render();
      setTimeout(() => {
        state.listenIdx++;
        state.listenFeedback = null;
        render();
        if (state.listenIdx < state.listenItems.length) {
          setTimeout(() => speak(state.listenItems[state.listenIdx].word, 0.85), 400);
        }
      }, 1800);
    });
  });

  // Spelling
  document.querySelectorAll('[data-spell-theme]').forEach(el => {
    el.addEventListener('click', () => { sfxClick(); startSpelling(el.dataset.spellTheme); });
  });
  const backSpellHome = document.getElementById('back-spellhome');
  if (backSpellHome) backSpellHome.addEventListener('click', () => { state.view = 'spellHome'; render(); });
  document.querySelectorAll('[data-letter-id]').forEach(b => {
    b.addEventListener('click', () => {
      const id = parseInt(b.dataset.letterId);
      const letterObj = state.spellLetters.find(l => l.id === id);
      if (!letterObj || letterObj.used) return;
      const emptyIdx = state.spellSlots.findIndex(s => !s);
      if (emptyIdx === -1) return;
      state.spellSlots[emptyIdx] = letterObj.letter;
      letterObj.used = true;
      // Check if filled
      if (state.spellSlots.every(s => s)) {
        const guess = state.spellSlots.join('').toLowerCase();
        const target = state.spellWord.en.toLowerCase();
        render();
        setTimeout(() => {
          const fb = document.getElementById('spell-feedback');
          if (guess === target) {
            document.querySelectorAll('.spell-slot').forEach(s => s.classList.add('correct'));
            sfxCorrect();
            if (fb) fb.innerHTML = '<span style="color:#3B6D11;">✨ 太棒了！「' + state.spellWord.en + '」</span>';
            setTimeout(nextSpellWord, 1500);
          } else {
            document.querySelectorAll('.spell-slot').forEach(s => s.classList.add('wrong'));
            sfxWrong();
            if (fb) fb.innerHTML = '<span style="color:#A32D2D;">再試試看！正確：' + state.spellWord.en + '</span>';
            setTimeout(() => {
              // reset slots/letters
              state.spellSlots = new Array(state.spellWord.en.length).fill('');
              state.spellLetters.forEach(l => l.used = false);
              render();
            }, 1800);
          }
        }, 50);
        return;
      }
      render();
    });
  });
  const spellListen = document.getElementById('spell-listen');
  if (spellListen) spellListen.addEventListener('click', () => speak(state.spellWord.en, 0.8));
  const spellClear = document.getElementById('spell-clear');
  if (spellClear) spellClear.addEventListener('click', () => {
    state.spellSlots = new Array(state.spellWord.en.length).fill('');
    state.spellLetters.forEach(l => l.used = false);
    render();
  });
  const spellSkip = document.getElementById('spell-skip');
  if (spellSkip) spellSkip.addEventListener('click', nextSpellWord);

  // Stats
  const statsReset = document.getElementById('stats-reset');
  if (statsReset) statsReset.addEventListener('click', () => {
    if (confirm('確定要清除所有進度嗎？星星跟解鎖的關卡都會歸零。')) {
      state.progress = {};
      state.totalWordsLearned = 0;
      state.totalSpoken = 0;
      state.totalQuizCorrect = 0;
      saveProgress(); saveStats();
      state.view = 'map';
      render();
    }
  });
}

// ============ RECOGNITION ============
function startRecognition() {
  const SR = window.webkitSpeechRecognition || window.SpeechRecognition;
  if (!SR) return;
  const rec = new SR();
  rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = false;
  const mic = document.getElementById('mic-btn');
  const result = document.getElementById('speak-result');
  mic.classList.add('recording');
  result.innerHTML = '<div class="result try">🎙️ 聽你說...</div>';
  rec.onresult = (e) => {
    const said = e.results[0][0].transcript.toLowerCase().replace(/[.,!?]/g,'').trim();
    const target = state.currentLevel.story[state.speakIdx].toLowerCase().replace(/[.,!?]/g,'').trim();
    const targetWords = target.split(' '), saidWords = said.split(' ');
    let matches = 0;
    targetWords.forEach(w => { if (saidWords.includes(w)) matches++; });
    const score = matches / targetWords.length;
    mic.classList.remove('recording');
    if (score >= 0.7) {
      result.innerHTML = '<div class="result good">👍 很棒！你說的：「' + said + '」</div>';
      state.tempScore.speak++;
      state.totalSpoken++; saveStats();
      sfxCorrect();
      setTimeout(nextSpeak, 1500);
    } else {
      result.innerHTML = '<div class="result try">🔁 再試一次！你說的：「' + said + '」<br>應該是：「' + state.currentLevel.story[state.speakIdx] + '」</div>';
    }
  };
  rec.onerror = (e) => {
    mic.classList.remove('recording');
    let msg = '沒聽到聲音，再試一次';
    if (e.error === 'not-allowed') msg = '請允許麥克風權限後再試';
    if (e.error === 'network') msg = '網路問題，請確認連線';
    result.innerHTML = '<div class="result try">' + msg + '</div>';
  };
  rec.onend = () => mic.classList.remove('recording');
  try { rec.start(); } catch(e) { mic.classList.remove('recording'); }
}

function nextSpeak() {
  state.speakIdx++;
  if (state.speakIdx >= state.currentLevel.story.length) {
    state.currentStep = 2; state.speakIdx = 0;
  }
  render();
}

function finishLevel() {
  const lvl = state.currentLevel;
  let stars = 1;
  if (state.tempScore.speak >= Math.ceil(lvl.story.length / 2)) stars++;
  if (state.tempScore.quiz) stars++;
  const key = levelKey(state.currentTheme, state.currentLevelIdx);
  const prev = state.progress[key] || { stars: 0 };
  const wasNew = !prev.completed;
  state.progress[key] = { completed: true, stars: Math.max(prev.stars, stars) };
  saveProgress();
  state.lastEarned = stars;
  state.view = 'reward';
  render();
  // celebrate
  sfxStar();
  if (stars >= 2) fireConfetti();
}

// ============ CHAT API ============
function startChatRecognition() {
  const SR = window.webkitSpeechRecognition || window.SpeechRecognition;
  if (!SR) return;
  const rec = new SR();
  rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = false;
  const mic = document.getElementById('chat-mic');
  mic.classList.add('recording');
  rec.onresult = (e) => {
    document.getElementById('chat-input').value = e.results[0][0].transcript;
    mic.classList.remove('recording');
  };
  rec.onerror = () => mic.classList.remove('recording');
  rec.onend = () => mic.classList.remove('recording');
  try { rec.start(); } catch(e) { mic.classList.remove('recording'); }
}

async function sendChat() {
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text) return;
  if (!state.apiKey) { alert('請先設定 API 金鑰'); return; }
  input.value = '';
  state.chatHistory.push({ role: 'user', content: text });
  render();

  const win = document.getElementById('chat-window');
  const loading = document.createElement('div');
  loading.className = 'msg-row';
  loading.innerHTML = '<div class="msg ai">...</div>';
  win.appendChild(loading);
  win.scrollTop = win.scrollHeight;

  try {
    const messages = state.chatHistory.map(m => ({ role: m.role, content: m.content }));
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': state.apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 200,
        system: state.currentChar.system,
        messages: messages
      })
    });
    const data = await res.json();
    if (data.error) {
      state.chatHistory.push({ role: 'assistant', content: '⚠️ Error: ' + data.error.message });
    } else {
      const reply = data.content[0].text;
      state.chatHistory.push({ role: 'assistant', content: reply });
      setTimeout(() => speak(reply, 0.9), 200);
    }
    render();
    const w = document.getElementById('chat-window');
    if (w) w.scrollTop = w.scrollHeight;
  } catch (err) {
    state.chatHistory.push({ role: 'assistant', content: '⚠️ 連線錯誤：' + err.message });
    render();
  }
}

// ============ LOAD ============
async function loadLevels() {
  try {
    const res = await fetch('levels.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    THEMES = data.themes;
    PETS = data.pets;
    CHARACTERS = data.characters;
    if (THEMES.length > 0) state.expandedThemes[THEMES[0].id] = true;
    render();
  } catch (e) {
    state.loadError = '載入關卡資料失敗：' + e.message + '<br><br>' +
      '<b>原因可能是：</b><br>' +
      '1. 你直接用瀏覽器開啟 index.html（file:// 開頭）→ 瀏覽器擋住讀取 levels.json<br>' +
      '2. levels.json 不在跟 index.html 同一個資料夾<br><br>' +
      '<b>解法：</b><br>' +
      '• <b>推薦</b>：直接上傳到 GitHub Pages，從網址開啟<br>' +
      '• 或在資料夾跑 <code>python3 -m http.server 8000</code>，瀏覽器開 http://localhost:8000';
    render();
  }
}

loadLevels();
