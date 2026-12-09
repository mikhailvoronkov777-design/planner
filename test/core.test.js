'use strict';

const path = require('path');
const assert = require('assert');
const C = require(path.join(__dirname, '..', 'planner-core.js'));

const base = new Date(2026, 11, 8, 10, 0, 0);

let passed = 0;
let failed = 0;

function t(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ' -> ' + (e && e.message));
  }
}

function task(id, date, time, priority, done) {
  return { id, text: id.toUpperCase(), tags: [], date, time, priority, duration: null, done: !!done };
}

const TASKS = [
  task('a', '2026-12-05', null, 'normal', false),
  task('b', '2026-12-08', '09:00', 'normal', false),
  task('c', '2026-12-08', '18:00', 'high', false),
  task('d', null, null, 'high', false),
  task('e', '2026-12-10', null, 'normal', false),
  task('f', '2026-12-01', null, 'high', true),
  task('g', '2026-12-09', null, 'normal', false),
  task('h', '2026-12-15', null, 'normal', false),
  task('i', '2026-12-16', null, 'normal', false)
];

t('plain text', () => {
  assert.deepStrictEqual(C.parseTask('купить хлеб', base), { text: 'Купить хлеб', tags: [], date: null, time: null, priority: 'normal', duration: null });
});

t('today ru', () => {
  const r = C.parseTask('позвонить в банк сегодня', base);
  assert.strictEqual(r.date, '2026-12-08');
  assert.strictEqual(r.text, 'Позвонить в банк');
});

t('tomorrow + в 15', () => {
  assert.deepStrictEqual(C.parseTask('позвонить маме завтра в 15', base), { text: 'Позвонить маме', tags: [], date: '2026-12-09', time: '15:00', priority: 'normal', duration: null });
});

t('послезавтра + dash cleanup', () => {
  const r = C.parseTask('послезавтра — заплатить за квартиру', base);
  assert.strictEqual(r.date, '2026-12-10');
  assert.strictEqual(r.text, 'Заплатить за квартиру');
});

t('в субботу', () => {
  const r = C.parseTask('купить продукты в субботу', base);
  assert.strictEqual(r.date, '2026-12-12');
  assert.strictEqual(r.text, 'Купить продукты');
});

t('в понедельник next week', () => {
  const r = C.parseTask('сдать отчёт в понедельник', base);
  assert.strictEqual(r.date, '2026-12-14');
});

t('short пн', () => {
  const r = C.parseTask('сдать отчёт пн', base);
  assert.strictEqual(r.date, '2026-12-14');
  assert.strictEqual(r.text, 'Сдать отчёт');
});

t('в 9:05', () => {
  const r = C.parseTask('позвонить маме в 9:05', base);
  assert.strictEqual(r.time, '09:05');
  assert.strictEqual(r.text, 'Позвонить маме');
});

t('bare 15:00', () => {
  const r = C.parseTask('вебинар в 15:00', base);
  assert.strictEqual(r.time, '15:00');
  assert.strictEqual(r.text, 'Вебинар');
});

t('утром', () => {
  assert.deepStrictEqual(C.parseTask('тренировка утром', base), { text: 'Тренировка', tags: [], date: null, time: '09:00', priority: 'normal', duration: null });
});

t('в 3 часа дня', () => {
  const r = C.parseTask('позвонить клиенту в 3 дня', base);
  assert.strictEqual(r.time, '15:00');
  assert.strictEqual(r.text, 'Позвонить клиенту');
});

t('в 9 утра', () => {
  const r = C.parseTask('созвон в 9 утра', base);
  assert.strictEqual(r.time, '09:00');
  assert.strictEqual(r.text, 'Созвон');
});

t('в 10 вечера', () => {
  const r = C.parseTask('посмотреть фильм в 10 вечера', base);
  assert.strictEqual(r.time, '22:00');
  assert.strictEqual(r.text, 'Посмотреть фильм');
});

t('v 18 en', () => {
  const r = C.parseTask('call back v 18', base);
  assert.strictEqual(r.time, '18:00');
  assert.strictEqual(r.text, 'Call back');
});

t('tags', () => {
  const r = C.parseTask('#работа и #дом разобрать коробки', base);
  assert.deepStrictEqual(r.tags, ['работа', 'дом']);
  assert.strictEqual(r.text, 'Разобрать коробки');
});

t('!!! high', () => {
  const r = C.parseTask('подготовить презентацию!!!', base);
  assert.strictEqual(r.priority, 'high');
  assert.strictEqual(r.text, 'Подготовить презентацию');
});

t('!! high', () => {
  assert.strictEqual(C.parseTask('подготовить презентацию!!', base).priority, 'high');
});

t('! low', () => {
  const r = C.parseTask('вынести мусор!', base);
  assert.strictEqual(r.priority, 'low');
  assert.strictEqual(r.text, 'Вынести мусор');
});

t('важно word', () => {
  const r = C.parseTask('важно — продлить страховку', base);
  assert.strictEqual(r.priority, 'high');
  assert.strictEqual(r.text, 'Продлить страховку');
});

t('срочно word', () => {
  const r = C.parseTask('срочно оплатить счёт', base);
  assert.strictEqual(r.priority, 'high');
  assert.strictEqual(r.text, 'Оплатить счёт');
});

t('неважно word + пятница', () => {
  const r = C.parseTask('неважно: разобрать почту в пятницу', base);
  assert.strictEqual(r.priority, 'low');
  assert.strictEqual(r.date, '2026-12-11');
  assert.strictEqual(r.text, 'Разобрать почту');
});

t('несрочно word', () => {
  const r = C.parseTask('несрочно обновить резюме', base);
  assert.strictEqual(r.priority, 'low');
  assert.strictEqual(r.text, 'Обновить резюме');
});

t('важное слово не ломается в слове', () => {
  const r = C.parseTask('достоверность данных', base);
  assert.strictEqual(r.priority, 'normal');
  assert.strictEqual(r.text, 'Достоверность данных');
});

t('duration 45 мин', () => {
  const r = C.parseTask('доделать отчёт за 45 мин', base);
  assert.strictEqual(r.duration, 45);
  assert.strictEqual(r.text, 'Доделать отчёт');
});

t('duration 45 минут', () => {
  const r = C.parseTask('доделать отчёт 45 минут', base);
  assert.strictEqual(r.duration, 45);
  assert.strictEqual(r.text, 'Доделать отчёт');
});

t('duration 1,5 часа', () => {
  const r = C.parseTask('посмотреть лекцию 1,5 часа', base);
  assert.strictEqual(r.duration, 90);
  assert.strictEqual(r.text, 'Посмотреть лекцию');
});

t('duration полтора часа', () => {
  const r = C.parseTask('посмотреть фильм полтора часа', base);
  assert.strictEqual(r.duration, 90);
  assert.strictEqual(r.text, 'Посмотреть фильм');
});

t('duration 1 час 30 мин', () => {
  const r = C.parseTask('посмотреть фильм 1 час 30 мин', base);
  assert.strictEqual(r.duration, 90);
  assert.strictEqual(r.text, 'Посмотреть фильм');
});

t('duration полчаса + вечером', () => {
  const r = C.parseTask('поставить гаджет на зарядку полчаса вечером', base);
  assert.strictEqual(r.duration, 30);
  assert.strictEqual(r.time, '19:00');
  assert.strictEqual(r.text, 'Поставить гаджет на зарядку');
});

t('relative через 30 мин', () => {
  const r = C.parseTask('выпить воду через 30 мин', base);
  assert.strictEqual(r.date, '2026-12-08');
  assert.strictEqual(r.time, '10:30');
  assert.strictEqual(r.text, 'Выпить воду');
});

t('relative через 2 часа', () => {
  const r = C.parseTask('напомнить попить воды через 2 часа', base);
  assert.strictEqual(r.time, '12:00');
  assert.strictEqual(r.text, 'Напомнить попить воды');
});

t('relative in 30 min en', () => {
  const r = C.parseTask('drink water in 30 min', base);
  assert.strictEqual(r.date, '2026-12-08');
  assert.strictEqual(r.time, '10:30');
  assert.strictEqual(r.text, 'Drink water');
});

t('date 25.12', () => {
  const r = C.parseTask('подать декларацию до 25.12', base);
  assert.strictEqual(r.date, '2026-12-25');
  assert.strictEqual(r.text, 'Подать декларацию');
});

t('date 01.03.2027', () => {
  const r = C.parseTask('отправить отчёт 01.03.2027', base);
  assert.strictEqual(r.date, '2027-03-01');
  assert.strictEqual(r.text, 'Отправить отчёт');
});

t('invalid date kept in text', () => {
  const r = C.parseTask('купить 32.13', base);
  assert.strictEqual(r.date, null);
  assert.strictEqual(r.text, 'Купить 32.13');
});

t('invalid time kept in text', () => {
  const r = C.parseTask('позвонить в 99', base);
  assert.strictEqual(r.time, null);
  assert.strictEqual(r.text, 'Позвонить в 99');
});

t('empty input', () => {
  const r = C.parseTask('   ', base);
  assert.strictEqual(r.text, 'Task');
});

t('combined', () => {
  assert.deepStrictEqual(C.parseTask('срочно: позвонить клиенту #финансы завтра в 9 утра!!! за 30 мин', base), { text: 'Позвонить клиенту', tags: ['финансы'], date: '2026-12-09', time: '09:00', priority: 'high', duration: 30 });
});

t('english tomorrow + at 3pm', () => {
  assert.deepStrictEqual(C.parseTask('call mom tomorrow at 3 pm #family !!!', base), { text: 'Call mom', tags: ['family'], date: '2026-12-09', time: '15:00', priority: 'high', duration: null });
});

t('capitalization', () => {
  assert.strictEqual(C.parseTask('купить МОЛОКО', base).text, 'Купить МОЛОКО');
});

t('time word без prep', () => {
  const r = C.parseTask('созвон 15:30 по проекту', base);
  assert.strictEqual(r.time, '15:30');
  assert.strictEqual(r.text, 'Созвон по проекту');
});

t('focus: overdue+today fill slots', () => {
  const r = C.focusFor(TASKS, base);
  assert.deepStrictEqual(r.focus.map((x) => x.id), ['a', 'b', 'c']);
  assert.deepStrictEqual(r.overdue.map((x) => x.id), ['a']);
  assert.deepStrictEqual(r.today.map((x) => x.id), ['b', 'c']);
});

t('focus: done excluded', () => {
  const r = C.focusFor(TASKS, base);
  assert.strictEqual(r.focus.some((x) => x.id === 'f'), false);
  assert.strictEqual(r.overdue.some((x) => x.id === 'f'), false);
});

t('focus: someday high fills slot', () => {
  const r = C.focusFor(TASKS.filter((x) => x.id !== 'a'), base);
  assert.deepStrictEqual(r.focus.map((x) => x.id), ['b', 'c', 'd']);
});

t('focus: future high fills slot', () => {
  const src = TASKS.filter((x) => x.id !== 'a' && x.id !== 'd').map((x) => (x.id === 'e' ? Object.assign({}, x, { priority: 'high' }) : x));
  const r = C.focusFor(src, base);
  assert.deepStrictEqual(r.focus.map((x) => x.id), ['b', 'c', 'e']);
});

t('focus: low someday skipped', () => {
  const src = TASKS.filter((x) => x.id !== 'a').map((x) => (x.id === 'd' ? Object.assign({}, x, { priority: 'low' }) : x));
  const r = C.focusFor(src, base);
  assert.deepStrictEqual(r.focus.map((x) => x.id), ['b', 'c']);
});

t('groups: buckets', () => {
  const g = C.groupTasks(TASKS, base);
  assert.deepStrictEqual([g.overdue.length, g.today.length, g.tomorrow.length, g.week.length, g.later.length, g.someday.length], [2, 2, 1, 2, 1, 1]);
});

t('groups: done stays in date bucket', () => {
  const g = C.groupTasks(TASKS, base);
  assert.strictEqual(g.overdue.some((x) => x.id === 'f'), true);
});

t('groups: today sorted by time', () => {
  const g = C.groupTasks(TASKS, base);
  assert.deepStrictEqual(g.today.map((x) => x.id), ['b', 'c']);
});

t('groups: week boundary 12-15 in, 12-16 out', () => {
  const g = C.groupTasks(TASKS, base);
  assert.strictEqual(g.week.some((x) => x.id === 'h'), true);
  assert.strictEqual(g.later.some((x) => x.id === 'i'), true);
});

t('share: headers and marks', () => {
  const s = C.shareText(TASKS, base);
  assert.ok(s.indexOf('Overdue:') !== -1, 'no overdue header');
  assert.ok(s.indexOf('Today:') !== -1, 'no today header');
  assert.ok(s.indexOf('[ ] C (18:00) !!') !== -1, 'no high mark');
  assert.ok(s.indexOf('[x] F') !== -1, 'no done mark');
});

t('share: empty', () => {
  assert.strictEqual(C.shareText([], base), 'My tasks\nNo tasks yet');
});

t('todayStr/fmtDate', () => {
  assert.strictEqual(C.todayStr(base), '2026-12-08');
  assert.strictEqual(C.fmtDate(C.addDays(base, 1)), '2026-12-09');
});

t('через 5 дней', () => {
  const r = C.parseTask('Оплатить счёт через 5 дней', base);
  assert.strictEqual(r.date, '2026-12-13');
  assert.strictEqual(r.text, 'Оплатить счёт');
});

t('через 2 недели', () => {
  assert.strictEqual(C.parseTask('тренировка через 2 недели', base).date, '2026-12-22');
});

t('через месяц', () => {
  assert.strictEqual(C.parseTask('обновить паспорт через месяц', base).date, '2027-01-08');
});

t('через неделю (слово)', () => {
  const r = C.parseTask('сдать отчёт через неделю', base);
  assert.strictEqual(r.date, '2026-12-15');
  assert.strictEqual(r.text, 'Сдать отчёт');
});

t('через день', () => {
  assert.strictEqual(C.parseTask('навести порядок через день', base).date, '2026-12-09');
});

t('in 3 days en', () => {
  const r = C.parseTask('call John in 3 days', base);
  assert.strictEqual(r.date, '2026-12-11');
  assert.strictEqual(r.text, 'Call John');
});

t('первый понедельник следующего месяца', () => {
  const r = C.parseTask('Встреча в первый понедельник следующего месяца', base);
  assert.strictEqual(r.date, '2027-01-04');
  assert.strictEqual(r.text, 'Встреча');
});

t('последняя пятница месяца', () => {
  const r = C.parseTask('Сдать отчёт в последнюю пятницу месяца', base);
  assert.strictEqual(r.date, '2026-12-25');
  assert.strictEqual(r.text, 'Сдать отчёт');
});

t('второй вторник этого месяца', () => {
  assert.strictEqual(C.parseTask('встреча во второй вторник этого месяца', base).date, '2026-12-08');
});

t('первый понедельник месяца без прилагательного', () => {
  const r = C.parseTask('Оплатить в первый понедельник месяца', base);
  assert.strictEqual(r.date, '2026-12-07');
  assert.strictEqual(r.text, 'Оплатить');
});

t('в конце недели', () => {
  assert.strictEqual(C.parseTask('Отчет в конце недели', base).date, '2026-12-13');
});

t('в конце месяца', () => {
  assert.strictEqual(C.parseTask('Оплатить в конце месяца', base).date, '2026-12-31');
});

t('first monday of next month en', () => {
  assert.strictEqual(C.parseTask('first monday of next month review', base).date, '2027-01-04');
});

t('last friday of this month en', () => {
  assert.strictEqual(C.parseTask('last friday of this month audit', base).date, '2026-12-25');
});

console.log('');
console.log('Total: ' + (passed + failed) + ' | Passed: ' + passed + ' | Failed: ' + failed);
if (failed) process.exit(1);
