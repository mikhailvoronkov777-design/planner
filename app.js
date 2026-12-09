(function () {
  'use strict';

  const C = window.PlannerCore;
  const $ = (id) => document.getElementById(id);

  const LS_TASKS = 'planner.tasks.v1';
  const LS_THEME = 'planner.theme.v1';

  const GROUP_LABEL = { overdue: 'Просрочено', today: 'Сегодня', tomorrow: 'Завтра', week: 'На этой неделе', later: 'Позже', someday: 'Когда-нибудь' };
  const PRIO_LABEL = { high: '!! важно', low: 'несрочно' };
  const PRIO_CLASS = { high: 'hi', low: 'lo' };

  const MAX_FILE_BYTES = 300 * 1024;
  const IMG_MAX_PX = 800;
  const IMG_QUALITY = 0.72;

  let tasks = load();
  let rec = null;
  let listening = false;
  let sessionActive = false;
  let sessionStart = 0;
  let committed = '';
  let toastTimer = null;
  let lbState = null;
  let attachTargetId = null;

  function load() {
    try {
      const raw = localStorage.getItem(LS_TASKS);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) return arr;
    } catch (e) { /* ignore */ }
    return [];
  }

  function save() {
    try {
      localStorage.setItem(LS_TASKS, JSON.stringify(tasks));
      return true;
    } catch (e) {
      return false;
    }
  }

  function toast(msg, long) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, long ? 5000 : 2600);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function today() { return C.todayStr(); }

  function isOverdue(t) {
    return !!t.date && !t.done && t.date < today();
  }

  function initTheme() {
    let th = null;
    try { th = localStorage.getItem(LS_THEME); } catch (e) { /* ignore */ }
    if (th !== 'light' && th !== 'dark') th = 'dark';
    document.documentElement.setAttribute('data-theme', th);
    const btn = $('themeBtn');
    btn.textContent = th === 'dark' ? '🌙' : '☀️';
    btn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      btn.textContent = next === 'dark' ? '🌙' : '☀️';
      try { localStorage.setItem(LS_THEME, next); } catch (e2) { /* ignore */ }
    });
  }

  function whenLabel(t) {
    if (t.date && t.time) return t.date.slice(5) + ' · ' + t.time;
    if (t.date) return t.date.slice(5);
    if (t.time) return t.time;
    return '';
  }

  function durLabel(mins) {
    if (!mins) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h && m) return '⏱ ' + h + ' ч ' + m + ' мин';
    if (h) return '⏱ ' + h + ' ч';
    return '⏱ ' + m + ' мин';
  }

  function sizeLabel(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' КБ';
    return bytes + ' Б';
  }

  function renderHint(r) {
    const el = $('hint');
    const chips = [];
    if (r.date) chips.push('📅 ' + r.date.slice(5));
    if (r.time) chips.push('⏰ ' + r.time);
    if (r.duration) chips.push(durLabel(r.duration));
    if (r.priority === 'high') chips.push('❗ важно');
    if (r.priority === 'low') chips.push('💤 несрочно');
    for (const tg of r.tags) chips.push('#' + esc(tg));
    el.innerHTML = chips.length
      ? chips.map((c) => '<span class="chip">' + c + '</span>').join('')
      : 'Можно говорить свободно: даты, время, !! важность, #теги, длительность';
  }

  function filesHTML(t) {
    if (!t.files || !t.files.length) return '';
    const items = t.files.map((f, i) => {
      if (f.isImg && f.data) {
        return '<button class="thumb" data-act="view" data-fi="' + i + '" title="' + esc(f.name) + '"><img src="' + f.data + '" alt="' + esc(f.name) + '"></button>';
      }
      return '<button class="thumb file" data-act="view" data-fi="' + i + '" title="' + esc(f.name) + '">' +
        '<span class="ficon">📄</span><span class="fname">' + esc(f.name) + '</span></button>';
    }).join('');
    return '<div class="thumbs">' + items + '</div>';
  }

  function taskHTML(t) {
    const ov = isOverdue(t);
    const when = whenLabel(t);
    const dur = durLabel(t.duration);
    const fcount = (t.files && t.files.length) ? t.files.length : 0;
    let meta = '';
    if (ov) meta += '<span class="ov">просрочено</span>';
    if (when) meta += '<span class="when">📅 ' + esc(when) + '</span>';
    if (t.priority !== 'normal') meta += '<span class="' + PRIO_CLASS[t.priority] + '">' + PRIO_LABEL[t.priority] + '</span>';
    if (dur) meta += '<span>' + esc(dur) + '</span>';
    if (fcount) meta += '<span>📎 ' + fcount + '</span>';
    for (const tg of t.tags) meta += '<span>#' + esc(tg) + '</span>';
    return (
      '<div class="task' + (t.done ? ' done' : '') + (ov ? ' ov-task' : '') + '" data-id="' + esc(t.id) + '">' +
      '<button class="check" data-act="toggle" aria-label="Готово">✓</button>' +
      '<div class="body"><div class="tt">' + esc(t.text) + '</div>' +
      (meta ? '<div class="meta">' + meta + '</div>' : '') +
      filesHTML(t) +
      '</div>' +
      '<div class="tools">' +
      '<button class="tool" data-act="attach" aria-label="Прикрепить файл" title="Прикрепить файл или фото">📎</button>' +
      '<button class="del" data-act="del" aria-label="Удалить" title="Удалить задачу">✕</button>' +
      '</div>' +
      '</div>'
    );
  }

  function render() {
    const g = C.groupTasks(tasks);
    const root = $('groups');
    let html = '';
    let empty = true;
    for (const key of C.GROUP_ORDER) {
      const list = g[key];
      if (!list.length && key !== 'today') continue;
      empty = false;
      html += '<section class="group ' + key + '">' +
        '<div class="group-h"><span class="gname">' + GROUP_LABEL[key] + '</span>' +
        '<span class="gcount">' + list.length + '</span></div>' +
        (list.length ? list.map(taskHTML).join('') : '<div class="empty-group">Пока пусто — добавь задачу голосом или текстом</div>') +
        '</section>';
    }
    if (empty) html = '<section class="group"><div class="empty-group">Задач нет. Нажми микрофон и продиктуй первую задачу.</div></section>';
    root.innerHTML = html;

    const f = C.focusFor(tasks);
    const fc = $('focusCard');
    const fl = $('focusList');
    const items = f.focus;
    if (!items.length) {
      fc.hidden = true;
    } else {
      fc.hidden = false;
      fl.innerHTML = items.map((t, i) =>
        '<div class="focus-item" data-id="' + esc(t.id) + '">' +
        '<span class="num">' + (i + 1) + '</span>' +
        '<div class="ft"><div class="tt">' + esc(t.text) + '</div>' +
        '<div class="when">' + esc(whenLabel(t) || 'без срока') + '</div></div>' +
        '<button class="check" data-act="toggle" aria-label="Готово">✓</button>' +
        '</div>'
      ).join('');
    }
  }

  function nextId() {
    return 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  }

  function addFromText(raw) {
    const text = String(raw || '').trim();
    if (!text) return 0;
    const parts = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    let added = 0;
    for (const p of parts) {
      const r = C.parseTask(p);
      tasks.push({ id: nextId(), text: r.text, tags: r.tags, date: r.date, time: r.time, priority: r.priority, duration: r.duration, files: [], done: false, created: today() });
      added++;
    }
    if (added) {
      if (!save()) {
        tasks.splice(tasks.length - added, added);
        toast('Хранилище заполнено — задача не сохранена', true);
        return 0;
      }
      render();
      toast(added > 1 ? 'Добавлено задач: ' + added : 'Добавлено: ' + tasks[tasks.length - 1].text);
    }
    return added;
  }

  function bindInput() {
    const inp = $('inp');
    inp.addEventListener('input', () => {
      if (sessionActive) committed = inp.value.trim();
      const v = inp.value.trim();
      if (!v) { $('hint').innerHTML = ''; return; }
      renderHint(C.parseTask(v.split(/\n+/)[0]));
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (addFromText(inp.value)) {
          inp.value = '';
          committed = '';
          $('hint').innerHTML = '';
        }
      }
    });
    $('add').addEventListener('click', () => {
      if (addFromText(inp.value)) {
        inp.value = '';
        committed = '';
        $('hint').innerHTML = '';
      }
      inp.focus();
    });
    $('share').addEventListener('click', () => {
      const s = C.shareText(tasks);
      if (navigator.share) {
        navigator.share({ title: 'Мои задачи', text: s }).catch(() => {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).then(() => toast('Список скопирован'), () => toast('Не удалось скопировать'));
      } else {
        toast('Поделиться недоступно');
      }
    });
  }

  function supportsSpeech() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  function setListeningUI(on) {
    listening = on;
    $('mic').classList.toggle('on', on);
    $('listening').hidden = !on;
  }

  function finalStop(silent) {
    sessionActive = false;
    if (rec) {
      try { rec.onend = null; rec.onresult = null; rec.onerror = null; rec.stop(); rec.abort(); } catch (e) { /* ignore */ }
      rec = null;
    }
    setListeningUI(false);
    if (!silent) {
      const v = $('inp').value.trim();
      if (v) {
        renderHint(C.parseTask(v.split(/\n+/)[0]));
        toast('Запись остановлена — проверь текст и нажми «Добавить»');
      }
    }
  }

  function appendResult(text) {
    const t = String(text || '').trim();
    if (!t) return;
    committed = committed ? committed + ' ' + t : t;
    const inp = $('inp');
    inp.value = committed;
    const first = committed.split(/\n+/)[0] || '';
    renderHint(C.parseTask(first));
  }

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast('Распознавание речи не поддерживается этим браузером — попробуй Chrome или Edge', true);
      return;
    }
    if (sessionActive) { finalStop(false); return; }
    sessionActive = true;
    sessionStart = Date.now();
    committed = $('inp').value.trim();
    setListeningUI(true);
    speakChunk();
  }

  function speakChunk() {
    if (!sessionActive) return;
    if (Date.now() - sessionStart > 600000) { finalStop(false); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    let r;
    try { r = new SR(); } catch (e) {
      sessionActive = false;
      setListeningUI(false);
      toast('Микрофон не запустился: ' + (e && e.message ? e.message : 'ошибка'), true);
      return;
    }
    rec = r;
    r.lang = 'ru-RU';
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onstart = () => setListeningUI(true);

    r.onresult = (e) => {
      let inter = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          appendResult(res[0].transcript);
        } else {
          inter += res[0].transcript;
        }
      }
      if (inter.trim()) {
        const inp = $('inp');
        inp.value = committed ? committed + ' ' + inter.trim() : inter.trim();
        const first = inp.value.trim().split(/\n+/)[0] || '';
        if (first) renderHint(C.parseTask(first));
      }
    };

    r.onerror = (e) => {
      if (!sessionActive) return;
      const fatal = e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'language-not-supported';
      if (fatal) {
        finalStop(true);
        const msgs = {
          'not-allowed': 'Нет доступа к микрофону. Нажми на 🔒 в адресной строке → разрешить микрофон',
          'service-not-allowed': 'Распознавание выключено. В Windows: Параметры → Конфиденциальность → Речь → включить онлайн-распознавание',
          'language-not-supported': 'Русское распознавание недоступно в этом браузере. Попробуй Chrome'
        };
        toast(msgs[e.error] || 'Ошибка: ' + e.error, true);
      } else if (e.error === 'not-found' || e.error === 'aborted') {
        /* chunk will restart via onend */
      } else if (e.error === 'no-speech') {
        toast('Слушаю…');
      } else if (e.error === 'network') {
        toast('Нет сети — распознавание требует интернет', true);
      }
    };

    r.onend = () => {
      rec = null;
      if (!sessionActive) return;
      setTimeout(speakChunk, 120);
    };

    try {
      r.start();
    } catch (err) {
      rec = null;
      if (sessionActive) {
        setTimeout(() => { if (sessionActive && !rec) speakChunk(); }, 400);
      } else {
        setListeningUI(false);
        toast('Микрофон не запустился: ' + (err && err.message ? err.message : 'ошибка'), true);
      }
    }
  }

  function initMic() {
    const mic = $('mic');
    const lst = $('listening');
    if (!supportsSpeech()) {
      mic.classList.add('off');
      mic.title = 'Распознавание речи недоступно в этом браузере';
      lst.hidden = true;
      mic.addEventListener('click', () => toast('Распознавание речи не поддерживается — попробуй Chrome или Edge', true));
      return;
    }
    mic.addEventListener('click', () => {
      if (sessionActive) finalStop();
      else startListening();
    });
  }

  function compressImage(file, cb) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) { cb(null); return; }
        if (w > IMG_MAX_PX || h > IMG_MAX_PX) {
          const k = IMG_MAX_PX / Math.max(w, h);
          w = Math.round(w * k);
          h = Math.round(h * k);
        }
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        cb(cv.toDataURL('image/jpeg', IMG_QUALITY));
      } catch (e) {
        cb(null);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { cb(null); URL.revokeObjectURL(url); };
    img.src = url;
  }

  function processFiles(fileList) {
    const t = tasks.find((x) => x.id === attachTargetId);
    attachTargetId = null;
    if (!t) return;
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    if (!t.files) t.files = [];
    const before = t.files.length;
    let pending = arr.length;
    let finished = false;
    const warn = [];

    const finish = () => {
      if (finished) return;
      finished = true;
      if (t.files.length === before) {
        toast('Ничего не прикреплено', true);
        return;
      }
      if (save()) {
        render();
        toast('Прикреплено файлов: ' + (t.files.length - before));
      } else {
        t.files.length = before;
        render();
        toast('Хранилище заполнено — вложение не сохранено', true);
      }
      if (warn.length) toast(warn[0], true);
    };

    for (const f of arr) {
      if (f.type && f.type.indexOf('image/') === 0) {
        compressImage(f, (data) => {
          if (data) t.files.push({ name: f.name, isImg: true, data });
          else warn.push('Не удалось прочитать картинку: ' + f.name);
          if (--pending === 0) finish();
        });
      } else if (f.size <= MAX_FILE_BYTES) {
        const r = new FileReader();
        r.onload = () => {
          t.files.push({ name: f.name, isImg: false, data: r.result, size: f.size });
          if (--pending === 0) finish();
        };
        r.onerror = () => {
          warn.push('Не удалось прочитать файл: ' + f.name);
          if (--pending === 0) finish();
        };
        r.readAsDataURL(f);
      } else {
        t.files.push({ name: f.name, isImg: false, data: null, size: f.size, metaOnly: true });
        warn.push('Файл «' + f.name + '» больше 300 КБ — сохранено только имя');
        if (--pending === 0) finish();
      }
    }
  }

  function openLightbox(taskId, fi) {
    const t = tasks.find((x) => x.id === taskId);
    if (!t || !t.files || !t.files[fi]) return;
    lbState = { taskId, fi };
    const f = t.files[fi];
    const body = $('lbBody');
    if (f.isImg && f.data) {
      body.innerHTML = '<img src="' + f.data + '" alt="' + esc(f.name) + '">';
    } else if (f.data) {
      body.innerHTML = '<div class="lb-file"><span class="ficon big">📄</span><div class="lb-name">' + esc(f.name) + '</div><div class="lb-size">' + sizeLabel(f.size || 0) + '</div></div>';
    } else {
      body.innerHTML = '<div class="lb-file"><span class="ficon big">📄</span><div class="lb-name">' + esc(f.name) + '</div><div class="lb-size">Содержимое не сохранялось (файл больше 300 КБ)</div></div>';
    }
    $('lbDl').hidden = !f.data;
    $('lb').hidden = false;
  }

  function closeLightbox() {
    lbState = null;
    $('lb').hidden = true;
  }

  function bindLightbox() {
    $('lbClose').addEventListener('click', closeLightbox);
    $('lbBg').addEventListener('click', closeLightbox);
    $('lbDel').addEventListener('click', () => {
      if (!lbState) return;
      const t = tasks.find((x) => x.id === lbState.taskId);
      if (t && t.files) {
        t.files.splice(lbState.fi, 1);
        if (save()) {
          render();
          toast('Вложение удалено');
        } else {
          toast('Не удалось сохранить изменение', true);
        }
      }
      closeLightbox();
    });
    $('lbDl').addEventListener('click', () => {
      if (!lbState) return;
      const t = tasks.find((x) => x.id === lbState.taskId);
      if (!t || !t.files) return;
      const f = t.files[lbState.fi];
      if (!f || !f.data) return;
      const a = document.createElement('a');
      a.href = f.data;
      a.download = f.name || 'file';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  function bindLists() {
    const root = $('groups');
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const wrap = btn.closest('.task');
      if (!wrap) return;
      const id = wrap.getAttribute('data-id');
      const t = tasks.find((x) => x.id === id);
      if (!t) return;
      const act = btn.getAttribute('data-act');
      if (act === 'toggle') {
        t.done = !t.done;
        save();
        render();
      } else if (act === 'del') {
        tasks = tasks.filter((x) => x.id !== id);
        save();
        render();
        toast('Удалено');
      } else if (act === 'attach') {
        attachTargetId = id;
        $('fileIn').value = '';
        $('fileIn').click();
      } else if (act === 'view') {
        openLightbox(id, parseInt(btn.getAttribute('data-fi'), 10));
      }
    });

    $('fileIn').addEventListener('change', (e) => processFiles(e.target.files));

    const fl = $('focusList');
    fl.addEventListener('click', (e) => {
      const btn = e.target.closest('button.check');
      if (!btn) return;
      const wrap = btn.closest('.focus-item');
      if (!wrap) return;
      const id = wrap.getAttribute('data-id');
      const t = tasks.find((x) => x.id === id);
      if (!t) return;
      t.done = !t.done;
      save();
      render();
      if (t.done) toast('Готово: ' + t.text);
    });
  }

  function init() {
    initTheme();
    bindInput();
    initMic();
    bindLists();
    bindLightbox();
    render();
  }

  init();
})();
