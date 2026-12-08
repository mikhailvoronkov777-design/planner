(function () {
  'use strict';

  const C = window.PlannerCore;
  const $ = (id) => document.getElementById(id);

  const LS_TASKS = 'planner.tasks.v1';
  const LS_THEME = 'planner.theme.v1';

  const GROUP_LABEL = { overdue: 'Просрочено', today: 'Сегодня', tomorrow: 'Завтра', week: 'На этой неделе', later: 'Позже', someday: 'Когда-нибудь' };
  const PRIO_LABEL = { high: '!! важно', low: 'несрочно' };
  const PRIO_CLASS = { high: 'hi', low: 'lo' };

  let tasks = load();
  let recognition = null;
  let listening = false;
  let toastTimer = null;

  function load() {
    try {
      const raw = localStorage.getItem(LS_TASKS);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) return arr;
    } catch (e) { /* ignore */ }
    return [];
  }

  function save() {
    try { localStorage.setItem(LS_TASKS, JSON.stringify(tasks)); } catch (e) { /* ignore */ }
  }

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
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
      try { localStorage.setItem(LS_THEME, next); } catch (e) { /* ignore */ }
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

  function taskHTML(t) {
    const ov = isOverdue(t);
    const when = whenLabel(t);
    const dur = durLabel(t.duration);
    let meta = '';
    if (ov) meta += '<span class="ov">просрочено</span>';
    if (when) meta += '<span class="when">📅 ' + esc(when) + '</span>';
    if (t.priority !== 'normal') meta += '<span class="' + PRIO_CLASS[t.priority] + '">' + PRIO_LABEL[t.priority] + '</span>';
    if (dur) meta += '<span>' + esc(dur) + '</span>';
    for (const tg of t.tags) meta += '<span>#' + esc(tg) + '</span>';
    return (
      '<div class="task' + (t.done ? ' done' : '') + (ov ? ' ov-task' : '') + '" data-id="' + esc(t.id) + '">' +
      '<button class="check" data-act="toggle" aria-label="Готово">✓</button>' +
      '<div class="body"><div class="tt">' + esc(t.text) + '</div>' +
      (meta ? '<div class="meta">' + meta + '</div>' : '') +
      '</div>' +
      '<button class="del" data-act="del" aria-label="Удалить">✕</button>' +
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
    if (!text) return;
    const parts = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    let added = 0;
    for (const p of parts) {
      const r = C.parseTask(p);
      tasks.push({ id: nextId(), text: r.text, tags: r.tags, date: r.date, time: r.time, priority: r.priority, duration: r.duration, done: false, created: today() });
      added++;
    }
    if (added) {
      save();
      render();
      toast(added > 1 ? 'Добавлено задач: ' + added : 'Добавлено: ' + tasks[tasks.length - 1].text);
    }
  }

  function bindInput() {
    const inp = $('inp');
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      if (!v) { $('hint').innerHTML = ''; return; }
      renderHint(C.parseTask(v.split(/\n+/)[0]));
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        addFromText(inp.value);
        inp.value = '';
        $('hint').innerHTML = '';
      }
    });
    $('add').addEventListener('click', () => {
      addFromText(inp.value);
      inp.value = '';
      $('hint').innerHTML = '';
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

  function initMic() {
    const mic = $('mic');
    const lst = $('listening');
    if (!supportsSpeech()) {
      mic.style.display = 'none';
      lst.hidden = true;
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SR();
    recognition.lang = 'ru-RU';
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      listening = true;
      mic.classList.add('on');
      lst.hidden = false;
    };
    recognition.onend = () => {
      listening = false;
      mic.classList.remove('on');
      lst.hidden = true;
    };
    recognition.onerror = (e) => {
      listening = false;
      mic.classList.remove('on');
      lst.hidden = true;
      const msgs = {
        'not-allowed': 'Нет доступа к микрофону — разреши его в браузере',
        'service-not-allowed': 'Распознавание речи недоступно в этом браузере',
        'no-speech': 'Речь не распознана, попробуй ещё раз'
      };
      toast(msgs[e.error] || 'Ошибка распознавания: ' + e.error);
    };
    recognition.onresult = (e) => {
      let finalText = '';
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + '\n';
        else interim += r[0].transcript;
      }
      const cur = finalText + interim;
      $('inp').value = cur;
      const first = cur.split(/\n+/).map((s) => s.trim()).filter(Boolean)[0] || '';
      if (first) renderHint(C.parseTask(first));
      if (finalText.trim()) {
        addFromText(finalText);
        $('inp').value = '';
        $('hint').innerHTML = '';
      }
    };

    mic.addEventListener('click', () => {
      if (!recognition) return;
      if (listening) {
        recognition.stop();
        return;
      }
      try {
        recognition.start();
      } catch (err) {
        toast('Микрофон не запустился: ' + (err && err.message ? err.message : 'ошибка'));
      }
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
      if (btn.getAttribute('data-act') === 'toggle') {
        t.done = !t.done;
        save();
        render();
      } else if (btn.getAttribute('data-act') === 'del') {
        tasks = tasks.filter((x) => x.id !== id);
        save();
        render();
        toast('Удалено');
      }
    });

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
    render();
  }

  init();
})();
