(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlannerCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WEEKDAY_MAP = {
    sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, wednesday: 3, wed: 3,
    thursday: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
    'воскресенье': 0, 'воскресение': 0, 'вс': 0,
    'понедельник': 1, 'пн': 1,
    'вторник': 2, 'вт': 2,
    'среду': 3, 'среда': 3, 'ср': 3,
    'четверг': 4, 'чт': 4,
    'пятницу': 5, 'пятница': 5, 'пт': 5,
    'субботу': 6, 'суббота': 6, 'сб': 6
  };

  const OFFSET_MAP = {
    today: 0, tomorrow: 1, 'day after tomorrow': 2,
    'сегодня': 0, 'завтра': 1, 'послезавтра': 2
  };

  const TIME_WORDS = {
    morning: '09:00', afternoon: '14:00', evening: '19:00', night: '21:00',
    'утром': '09:00', 'днем': '14:00', 'днём': '14:00', 'вечером': '19:00', 'ночью': '21:00'
  };

  const MERIDIEM_RU = '(утра|дня|вечера|ночи)';

  const HIGH_WORDS_EN = ['important', 'urgent', 'urgently', 'critically', 'asap'];
  const LOW_WORDS_EN = ['unimportant', 'minor', 'whenever', 'if there is time'];

  const RE_TAG = /#([^\s#.,!?;:]+)/g;

  const RE_IN_RU = /(^|\s)через\s+(\d{1,3})\s*(мин[а-яё]*|час[а-яё]*|ч)(?=$|\s|[.,!?;:])/gi;
  const RE_IN_EN = /\bin\s+(\d{1,3})\s*(minutes|mins|min|hours|hrs|hr|h|g)\b/gi;

  const RE_DUR_HALF_RU = /(^|\s)полчаса(?=$|\s|[.,!?;:])/gi;
  const RE_DUR_ONEHALF_RU = /(^|\s)полтор[аы]\s*час[а-яё]*/gi;
  const RE_DUR_HALF_EN = /\bhalf an hour\b/gi;
  const RE_DUR_ONEHALF_EN = /\b(?:one and a half|an hour and a half)(?:\s*(?:hours?|hrs?))?\b/gi;
  const RE_DUR_H_RU = /(^|\s)(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:час[а-яё]*|ч)(?:\s+(\d{1,2})\s*мин[а-яё]*)?(?=$|\s|[.,!?;:])/gi;
  const RE_DUR_H_EN = /\b(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|g)\b(?:\s*(\d{1,2})\s*(minutes|mins|min|m)\b)?/gi;
  const RE_DUR_M_RU = /(^|\s)(\d{1,3})\s*мин[а-яё]*(?=$|\s|[.,!?;:])/gi;
  const RE_DUR_M_EN = /\b(\d{1,3})\s*(minutes|mins|min|m)\b/gi;

  const RE_DATE_WORD_RU = /(^|\s)(послезавтра|сегодня|завтра|воскресенье|воскресение|понедельник|вторник|среду|среда|четверг|пятницу|пятница|субботу|суббота)(?=$|\s|[.,!?;:])/gi;
  const RE_DATE_WORD_SHORT_RU = /(^|\s)(вс|пн|вт|ср|чт|пт|сб)(?=$|\s|[.,!?;:])/gi;
  const RE_DATE_WORD_EN = /\b(?:on\s+|v\s+)?(day after tomorrow|sunday|sun|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|tomorrow|today)\b/gi;
  const RE_DATE_NUM = /\b(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?\b/g;

  const RE_IN_N_RU = /(^|\s)через\s+(\d{1,3})\s*(дн[а-яё]*|недел[а-яё]*|мес[а-яё]*)(?=$|\s|[.,!?;:])/gi;
  const RE_IN_WORD_RU = /(^|\s)через\s+(день|неделю|месяц|год)(?=$|\s|[.,!?;:])/gi;
  const RE_IN_N_EN = /\bin\s+(\d{1,3})\s*(days?|weeks?|months?)\b/gi;
  const RE_IN_WORD_EN = /\b(?:in|after)\s+a\s+(day|week|month)\b/gi;

  const ORD_NUM = { 'перв': 1, 'втор': 2, 'трет': 3, 'четвёрт': 4, 'четверт': 4, 'пят': 5, 'шест': 6, 'седьм': 7, 'последн': -1 };
  const WD_NUM_RU = { 'понедельник': 1, 'вторник': 2, 'среду': 3, 'среда': 3, 'четверг': 4, 'пятницу': 5, 'пятница': 5, 'субботу': 6, 'суббота': 6, 'воскресенье': 0, 'воскресение': 0 };
  const RE_ORD_WEEKDAY_RU = new RegExp('(^|\\s)(перв[а-яё]*|втор[а-яё]*|трет[а-яё]*|четвёрт[а-яё]*|четверт[а-яё]*|пят[а-яё]*|шест[а-яё]*|седьм[а-яё]*|последн[а-яё]*)\\s+(понедельник|вторник|среду|среда|четверг|пятницу|пятница|субботу|суббота|воскресенье|воскресение)(\\s+(?:этого|текущего|следующего)?\\s*месяца|\\s+следующего|)(?=$|\\s|[.,!?;:])', 'gi');
  const RE_MONTH_END_RU = /(^|\s)в\s+конце\s+(недели|месяца)(?=$|\s|[.,!?;:])/gi;

  const ORD_NUM_EN = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1 };
  const WD_NUM_EN = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const RE_ORD_WEEKDAY_EN = /\b(first|second|third|fourth|fifth|last)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\s+of\s+(this|next)\s+month)?\b/gi;
  const RE_MONTH_END_EN = /\b(?:at\s+the\s+)?end\s+of\s+(?:the\s+)?(week|month)\b/gi;

  const RE_TIME_PREP_RU = new RegExp('(^|\\s)в\\s+(\\d{1,2})(?::(\\d{2}))?(?:\\s+' + MERIDIEM_RU + ')?(?=$|\\s|[.,!?;:])', 'gi');
  const RE_TIME_PREP_EN = /\b(?:at|v|until|by)\s+(\d{1,2})(?::(\d{2}))?(?:\s*(am|pm))?\b/gi;
  const RE_TIME_BARE = /\b(\d{1,2}):(\d{2})\b/g;
  const RE_TIME_WORD_RU = /(^|\s)(утром|днем|днём|вечером|ночью)(?=$|\s|[.,!?;:])/gi;
  const RE_TIME_WORD_EN = /\b(morning|afternoon|evening|night)\b/gi;

  const RE_PRIO_LOW_RU = /(^|\s)(неважно|не\s+важно|несрочн[аоеы]|не\s+срочн[аоеы]|неважн[аоеы]|не\s+важн[аоеы])(?=$|\s|[.,!?;:])/gi;
  const RE_PRIO_LOW_EN = /\b(unimportant|minor|whenever|if there is time)\b/gi;
  const RE_PRIO_HIGH_RU = /(?<![а-яёa-z])(важн[аоеы]|срочн[аоеы])(?=$|\s|[.,!?;:])/gi;
  const RE_PRIO_HIGH_EN = /\b(important|urgent|urgently|critically|asap)\b/gi;
  const RE_PRIO_MARK = /!{1,3}(?=\s|$|[.,;:?])/g;

  const RE_SPACES = /\s+/g;
  const RE_SPACE_PUNCT = /\s+([,.;:!?])/g;
  const RE_EDGE_PUNCT = /^[,.;:!?\-–—\s]+|[,.;:!?\-–—\s]+$/g;
  const RE_TRAILING = /(?:\s+(?:for|and|or|v|on|at|by|until|to|about|from|with|in|the|this|that|за|в|на|до|к|об|о|по|и|или|для|через|утра|дня|вечера|ночи))+\s*$/i;
  const RE_LEADING = /^(?:and|or|but|и|а|но|или)\s+/i;

  const GROUP_ORDER = ['overdue', 'today', 'tomorrow', 'week', 'later', 'someday'];
  const GROUP_LABEL = { overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', week: 'This week', later: 'Later', someday: 'Someday' };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function todayStr(now) { return fmtDate(now || new Date()); }

  function addDays(now, n) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + n);
    return d;
  }

  function weekdayMon(now) {
    const wd = now.getDay();
    return wd === 0 ? 7 : wd;
  }

  function endOfWeek(base) {
    const x = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    x.setDate(x.getDate() + (7 - weekdayMon(x)));
    return x;
  }

  function durMinutes(n, unit) {
    const u = String(unit || '').toLowerCase();
    return (u.charAt(0) === 'h' || u === 'g' || u.charAt(0) === 'ч') ? n * 60 : n;
  }

  function prioRank(p) { return p === 'high' ? 0 : (p === 'low' ? 2 : 1); }

  function cmpTask(a, b) {
    const ka = (a.date || '9999-12-31') + ' ' + (a.time || '23:59');
    const kb = (b.date || '9999-12-31') + ' ' + (b.time || '23:59');
    if (ka !== kb) return ka < kb ? -1 : 1;
    return prioRank(a.priority) - prioRank(b.priority);
  }

  function nthWeekdayOfMonth(year, month, weekday, nth) {
    const y2 = year + Math.floor(month / 12);
    const m2 = ((month % 12) + 12) % 12;
    if (nth > 0) {
      const d = new Date(y2, m2, 1);
      const shift = (weekday - d.getDay() + 7) % 7;
      d.setDate(1 + shift + (nth - 1) * 7);
      return d.getMonth() === m2 ? d : null;
    }
    const d = new Date(y2, m2 + 1, 0);
    const back = (d.getDay() - weekday + 7) % 7;
    d.setDate(d.getDate() - back);
    return d;
  }

  function parseTask(raw, now) {
    const base = now || new Date();
    let text = String(raw == null ? '' : raw);
    const res = { text: '', tags: [], date: null, time: null, priority: 'normal', duration: null };

    const setTime = (h, m) => {
      if (!(h >= 0 && h <= 23 && m >= 0 && m <= 59)) return false;
      res.time = pad2(h) + ':' + pad2(m);
      return true;
    };

    text = text.replace(RE_TAG, (m, tag) => { res.tags.push(tag.toLowerCase()); return ' '; });

    text = text.replace(RE_IN_RU, (m, pre, n, unit) => {
      const mins = durMinutes(parseInt(n, 10), unit.charAt(0) === 'ч' ? 'h' : 'm');
      const d = new Date(base.getTime() + mins * 60000);
      res.date = fmtDate(d);
      res.time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      return ' ';
    });
    text = text.replace(RE_IN_EN, (m, n, unit) => {
      const mins = durMinutes(parseInt(n, 10), unit);
      const d = new Date(base.getTime() + mins * 60000);
      res.date = fmtDate(d);
      res.time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      return ' ';
    });

    text = text.replace(RE_DUR_HALF_RU, () => { res.duration = 30; return ' '; });
    text = text.replace(RE_DUR_ONEHALF_RU, () => { res.duration = 90; return ' '; });
    text = text.replace(RE_DUR_HALF_EN, () => { res.duration = 30; return ' '; });
    text = text.replace(RE_DUR_ONEHALF_EN, () => { res.duration = 90; return ' '; });
    text = text.replace(RE_DUR_H_RU, (m, pre, n, extra) => {
      const h = parseFloat(String(n).replace(',', '.'));
      if (!isFinite(h) || h <= 0 || h > 24) return m;
      let mins = Math.round(h * 60);
      if (extra) {
        const em = parseInt(extra, 10);
        if (em >= 0 && em < 60) mins += em;
      }
      res.duration = mins;
      return ' ';
    });
    text = text.replace(RE_DUR_H_EN, (m, n, hu, extra, mu) => {
      const h = parseFloat(String(n).replace(',', '.'));
      if (!isFinite(h) || h <= 0 || h > 24) return m;
      let mins = Math.round(h * 60);
      if (extra) {
        const em = parseInt(extra, 10);
        if (em >= 0 && em < 60) mins += em;
      }
      res.duration = mins;
      return ' ';
    });
    text = text.replace(RE_DUR_M_RU, (m, pre, n) => {
      const v = parseInt(n, 10);
      if (!(v > 0 && v <= 600)) return m;
      res.duration = v;
      return ' ';
    });
    text = text.replace(RE_DUR_M_EN, (m, n) => {
      const v = parseInt(n, 10);
      if (!(v > 0 && v <= 600)) return m;
      res.duration = v;
      return ' ';
    });

    text = text.replace(RE_ORD_WEEKDAY_RU, (m, pre, ord, wd, nxt) => {
      const key = String(ord).toLowerCase();
      let nth = null;
      for (const k of Object.keys(ORD_NUM)) { if (key.indexOf(k) === 0) { nth = ORD_NUM[k]; break; } }
      const wd2 = WD_NUM_RU[String(wd).toLowerCase()];
      if (nth == null || wd2 == null) return m;
      const nextMonth = String(nxt || '').toLowerCase().indexOf('следующ') !== -1;
      const d = nthWeekdayOfMonth(base.getFullYear(), nextMonth ? base.getMonth() + 1 : base.getMonth(), wd2, nth);
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    });

    text = text.replace(RE_MONTH_END_RU, (m, pre, unit) => {
      const d = String(unit).toLowerCase() === 'недели' ? endOfWeek(base) : new Date(base.getFullYear(), base.getMonth() + 1, 0);
      res.date = fmtDate(d);
      return ' ';
    });

    text = text.replace(RE_IN_N_RU, (m, pre, n, unit) => {
      const u = String(unit).toLowerCase();
      const num = parseInt(n, 10);
      let d = null;
      if (u.indexOf('дн') === 0) d = addDays(base, num);
      else if (u.indexOf('недел') === 0) d = addDays(base, num * 7);
      else if (u.indexOf('мес') === 0) d = new Date(base.getFullYear(), base.getMonth() + num, base.getDate());
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    });
    text = text.replace(RE_IN_WORD_RU, (m, pre, w) => {
      const key = String(w).toLowerCase();
      let d = null;
      if (key === 'день') d = addDays(base, 1);
      else if (key === 'неделю') d = addDays(base, 7);
      else if (key === 'месяц') d = new Date(base.getFullYear(), base.getMonth() + 1, base.getDate());
      else if (key === 'год') d = new Date(base.getFullYear() + 1, base.getMonth(), base.getDate());
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    });
    text = text.replace(RE_IN_N_EN, (m, n, unit) => {
      const u = String(unit).toLowerCase();
      const num = parseInt(n, 10);
      let d = null;
      if (u.indexOf('day') === 0) d = addDays(base, num);
      else if (u.indexOf('week') === 0) d = addDays(base, num * 7);
      else if (u.indexOf('month') === 0) d = new Date(base.getFullYear(), base.getMonth() + num, base.getDate());
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    });
    text = text.replace(RE_IN_WORD_EN, (m, w) => {
      const key = String(w).toLowerCase();
      const d = key === 'day' ? addDays(base, 1) : key === 'week' ? addDays(base, 7) : new Date(base.getFullYear(), base.getMonth() + 1, base.getDate());
      res.date = fmtDate(d);
      return ' ';
    });

    text = text.replace(RE_ORD_WEEKDAY_EN, (m, ord, wd, ofm) => {
      const nth = ORD_NUM_EN[String(ord).toLowerCase()];
      const wd2 = WD_NUM_EN[String(wd).toLowerCase()];
      const nextMonth = String(ofm || '').toLowerCase() === 'next';
      if (nth == null || wd2 == null) return m;
      const d = nthWeekdayOfMonth(base.getFullYear(), nextMonth ? base.getMonth() + 1 : base.getMonth(), wd2, nth);
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    });
    text = text.replace(RE_MONTH_END_EN, (m, unit) => {
      const d = String(unit).toLowerCase() === 'week' ? endOfWeek(base) : new Date(base.getFullYear(), base.getMonth() + 1, 0);
      res.date = fmtDate(d);
      return ' ';
    });

    const applyDateWord = (m, pre, w) => {
      const key = w.toLowerCase();
      let d = null;
      if (Object.prototype.hasOwnProperty.call(OFFSET_MAP, key)) d = addDays(base, OFFSET_MAP[key]);
      else if (Object.prototype.hasOwnProperty.call(WEEKDAY_MAP, key)) d = addDays(base, (WEEKDAY_MAP[key] - base.getDay() + 7) % 7);
      if (!d) return m;
      res.date = fmtDate(d);
      return ' ';
    };
    text = text.replace(RE_DATE_WORD_RU, applyDateWord);
    text = text.replace(RE_DATE_WORD_SHORT_RU, applyDateWord);
    text = text.replace(RE_DATE_WORD_EN, (m, w) => applyDateWord(m, '', w));

    text = text.replace(RE_DATE_NUM, (m, dd, mm, yy) => {
      const day = parseInt(dd, 10);
      const mon = parseInt(mm, 10);
      if (day < 1 || day > 31 || mon < 1 || mon > 12) return m;
      let year = base.getFullYear();
      if (yy) {
        const y = parseInt(yy, 10);
        year = yy.length <= 2 ? 2000 + y : y;
      }
      const d = new Date(year, mon - 1, day);
      if (d.getDate() !== day || d.getMonth() !== mon - 1) return m;
      res.date = fmtDate(d);
      return ' ';
    });

    const applyMeridiem = (hh, mer) => {
      const h = parseInt(hh, 10);
      const m = mer ? mer.toLowerCase() : '';
      if (m === 'утра') return [h === 12 ? 0 : h, 0];
      if (m === 'дня') return [h < 12 ? h + 12 : h, 0];
      if (m === 'вечера') return [h < 12 ? h + 12 : h, 0];
      if (m === 'ночи') return [h === 12 ? 0 : h, 0];
      return [h, 0];
    };

    text = text.replace(RE_TIME_PREP_RU, (m, pre, hh, mi, mer) => {
      const [H, M] = applyMeridiem(hh, mer);
      return setTime(H, mi ? parseInt(mi, 10) : M) ? ' ' : m;
    });
    text = text.replace(RE_TIME_PREP_EN, (m, h, mi, ap) => {
      let hh = parseInt(h, 10);
      const mm = mi ? parseInt(mi, 10) : 0;
      const p = (ap || '').toLowerCase();
      if (p === 'pm' && hh < 12) hh += 12;
      if (p === 'am' && hh === 12) hh = 0;
      return setTime(hh, mm) ? ' ' : m;
    });
    text = text.replace(RE_TIME_BARE, (m, h, mi) => (setTime(parseInt(h, 10), parseInt(mi, 10)) ? ' ' : m));

    const applyTimeWord = (m, pre, w) => {
      const t = TIME_WORDS[w.toLowerCase()];
      if (!t) return m;
      if (!res.time) res.time = t;
      return ' ';
    };
    text = text.replace(RE_TIME_WORD_RU, applyTimeWord);
    text = text.replace(RE_TIME_WORD_EN, (m, w) => applyTimeWord(m, '', w));

    text = text.replace(RE_PRIO_LOW_RU, (m, pre) => { res.priority = 'low'; return ' '; });
    text = text.replace(RE_PRIO_LOW_EN, (m) => { res.priority = 'low'; return ' '; });
    text = text.replace(RE_PRIO_HIGH_RU, (m) => { res.priority = 'high'; return ' '; });
    text = text.replace(RE_PRIO_HIGH_EN, (m) => { res.priority = 'high'; return ' '; });
    text = text.replace(RE_PRIO_MARK, (m) => {
      if (m.length >= 2) res.priority = 'high';
      else if (res.priority === 'normal') res.priority = 'low';
      return ' ';
    });

    text = text.replace(RE_SPACES, ' ').replace(RE_SPACE_PUNCT, '$1').replace(RE_EDGE_PUNCT, '').trim();
    for (let i = 0; i < 8; i++) text = text.replace(RE_TRAILING, '').replace(RE_LEADING, '').trim();
    if (!text) text = 'Task';
    res.text = text.charAt(0).toUpperCase() + text.slice(1);
    return res;
  }

  function groupTasks(tasks, now) {
    const base = now || new Date();
    const today = fmtDate(base);
    const tom = fmtDate(addDays(base, 1));
    const weekEnd = fmtDate(addDays(base, 7));
    const g = { overdue: [], today: [], tomorrow: [], week: [], later: [], someday: [] };
    const list = Array.isArray(tasks) ? tasks : [];
    for (const t of list) {
      if (!t.date) g.someday.push(t);
      else if (t.date < today) g.overdue.push(t);
      else if (t.date === today) g.today.push(t);
      else if (t.date === tom) g.tomorrow.push(t);
      else if (t.date <= weekEnd) g.week.push(t);
      else g.later.push(t);
    }
    for (const k of GROUP_ORDER) g[k].sort(cmpTask);
    return g;
  }

  function focusFor(tasks, now) {
    const live = (Array.isArray(tasks) ? tasks : []).filter((t) => !t.done);
    const g = groupTasks(live, now);
    const focus = g.overdue.concat(g.today).sort(cmpTask).slice(0, 3);
    const future = g.tomorrow.concat(g.week, g.later);
    for (const t of future) {
      if (focus.length >= 3) break;
      if (t.priority === 'high' && focus.indexOf(t) < 0) focus.push(t);
    }
    for (const t of g.someday) {
      if (focus.length >= 3) break;
      if (t.priority !== 'low' && focus.indexOf(t) < 0) focus.push(t);
    }
    return { focus, overdue: g.overdue, today: g.today };
  }

  function shareText(tasks, now) {
    const g = groupTasks(tasks, now);
    const lines = ['My tasks'];
    let any = false;
    for (const k of GROUP_ORDER) {
      if (!g[k].length) continue;
      any = true;
      lines.push('', GROUP_LABEL[k] + ':');
      for (const t of g[k]) {
        let line = (t.done ? '[x] ' : '[ ] ') + t.text;
        if (t.time) line += ' (' + t.time + ')';
        if (t.priority === 'high') line += ' !!';
        lines.push(line);
      }
    }
    if (!any) lines.push('No tasks yet');
    return lines.join('\n');
  }

  return { parseTask, focusFor, groupTasks, shareText, todayStr, fmtDate, addDays, cmpTask, GROUP_ORDER, GROUP_LABEL };
});
