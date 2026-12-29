const test = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const { lessons } = load('src/lib/lessons');
const { courseTotals, recentPractice } = load('src/lib/progressSummary');

test('milestones count unique real lessons and include open trades, but do not grant a first season by count', () => {
  const ids = lessons.map(item => item.id);
  const wallet = { positions: [{}], history: Array(9).fill({}) };
  const totals = courseTotals(['unknown', ...ids.slice(1), ids[1]], wallet);
  assert.equal(totals.lessons, 82);
  assert.equal(totals.seasons, 8);
  assert.equal(totals.firstSeason, false);
  assert.equal(totals.trades, 10);
  assert.equal(courseTotals(ids, wallet).seasons, 9);
  assert.equal(courseTotals(ids.slice(-3), wallet).seasons, 1);
  assert.equal(courseTotals(ids.slice(0, 10), wallet).firstSeason, true);
});

test('seven-day activity crosses a UTC year boundary and ignores duplicate, old and future events', () => {
  const today = new Date('2027-01-02T02:59:00+03:00');
  const week = recentPractice(['2026-12-26', '2026-12-25', '2027-01-01', '2027-01-01', '2027-01-02'], today);
  assert.equal(week.length, 7);
  assert.deepEqual(Array.from(week.filter(d => d.active), d => d.day), ['2026-12-26', '2027-01-01']);
  assert.equal(week.at(-1).day, '2027-01-01');
});

test('Progress waits for course and practice, offers retry and resumes the saved daily instead of an unrelated puzzle', () => {
  const { emptyPractice, beginDaily, startPuzzle } = load('src/lib/practiceLog');
  const { puzzleByCode } = load('src/lib/puzzles');
  const practice = { ready: true, value: startPuzzle(beginDaily(emptyPractice, new Date('2026-01-01')), puzzleByCode('PW21')),
    update(fn) { this.value = fn(this.value); } };
  const course = { ready: false, value: { first: {} }, retry: () => {} };
  const routes = [];
  const react = { useState: initial => [initial, () => {}], createElement: (type, props, ...children) => ({ type, ...props, children }) };
  react.default = react;
  const { PracticeProgress } = local({
    'expo-router': { router: { push: value => routes.push(value) } }, react, 'react-native': { View: 'View' },
    '../lib/learnerRecords': { useLearnerRecord: () => practice },
    '../lib/usePracticeDay': { usePracticeDay: () => new Date('2026-02-01') },
    '../lib/workspace': { useWorkspace: () => ({ completed: [], wallet: { positions: [], history: [] } }) },
    '../lib/lessonProgress': { useLessonProgress: () => course },
    './CourseCertificate': { CourseCertificate: 'certificate' },
    './design': { LoadingState: 'loading', AppButton: 'button' }, './reference': {},
  })('src/components/PracticeProgress');
  const button = label => {
    function find(node) { return node?.label === label ? node : node?.children?.map(find).find(Boolean); }
    return find(PracticeProgress());
  };
  assert.equal(PracticeProgress().type, 'loading');
  course.error = 'restore failed';
  assert.equal(button('Retry progress').onPress, course.retry);
  course.error = '';
  course.ready = true;
  practice.ready = false;
  assert.equal(PracticeProgress().type, 'loading');
  practice.ready = true;
  button('Resume daily challenge').onPress();
  assert.equal(practice.value.active, 'daily-2026-01-01');
  assert.equal(routes[0].params.open, 'daily');
});

test('the UTC refresh sleeps when hidden, runs only at midnight and cleans up on blur', () => {
  let date = '2026-12-31T23:59:59.123Z';
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [date])); } }
  let subscription, cleanup, now;
  const timers = new Map();
  const AppState = { currentState: 'active', addEventListener(_, fn) {
    subscription = fn; return { remove: () => { subscription = null; } };
  } };
  const { usePracticeDay } = local({
    react: { useCallback: fn => fn, useState: init => { now = init(); return [now, fn => { now = fn(now); }]; } },
    'react-native': { AppState }, 'expo-router': { useFocusEffect: fn => { cleanup = fn(); } },
  }, { Date: Clock, setTimeout: (fn, ms) => { timers.set(fn, ms); return fn; }, clearTimeout: fn => timers.delete(fn) })('src/lib/usePracticeDay');
  usePracticeDay();
  assert.deepEqual([...timers.values()], [877]);
  AppState.currentState = 'background'; subscription();
  assert.equal(timers.size, 0);
  date = '2027-01-01T10:00:00Z';
  AppState.currentState = 'active'; subscription();
  assert.equal(now.toISOString().slice(0,10), '2027-01-01');
  assert.equal(timers.size, 1);
  cleanup();
  assert.equal(subscription, null);
  assert.equal(timers.size, 0);
});

function renderProgress() {
  const { emptyPractice } = load('src/lib/practiceLog');
  const { initialProgress } = load('src/lib/lessonAttempts');
  const practice = { ready: true, value: emptyPractice, update(fn) { this.value = fn(this.value); } };
  const course = { ready: true, value: initialProgress };
  const state = { language: 'en', completed: [], preferences: { goal: 'Practice trading' }, wallet: { positions: [], history: [] } };
  const routes = [];
  const react = { useState: value => [value, () => {}], createElement: (type, props, ...children) => ({ type, ...props, children }) };
  react.default = react;
  const { PracticeProgress } = local({
    react, 'react-native': { View: 'view' }, 'expo-router': { router: { push: value => routes.push(value) } },
    '../ads/seasonAd': { supportsSeasonAds: true },
    '../lib/learnerRecords': { useLearnerRecord: () => practice },
    '../lib/usePracticeDay': { usePracticeDay: () => new Date('2027-01-01') },
    '../lib/workspace': { useWorkspace: () => state },
    '../lib/lessonProgress': { useLessonProgress: () => course },
    './CourseCertificate': { CourseCertificate: 'certificate' },
    './design': { AppButton: 'button' }, './reference': {},
  })('src/components/PracticeProgress');
  function nodes(node) {
    if (Array.isArray(node)) return node.flatMap(nodes);
    if (!node || typeof node !== 'object' || node.visible === false) return [];
    return [node, ...nodes(node.children)];
  }
  const find = predicate => nodes(PracticeProgress()).find(predicate);
  const button = label => find(node => node.label === label);
  return { state, course, practice, routes, find, button };
}

test('Progress presents the same next lesson number it sends to Learn', () => {
  const { state, routes, button } = renderProgress();
  state.preferences = { experience: 'Complete beginner' };
  state.completed = [lessons[0].id];
  button('Continue to lesson 2').onPress();
  assert.equal(routes[0].pathname, '/(tabs)/learn');
  assert.equal(routes[0].params.resumeLesson, '2');
});

test('reviewing a missed daily with a locked lesson preserves the daily and standalone answers separately', () => {
  const { practice, routes, button } = renderProgress();
  const { dailyPuzzle, beginDaily, startPuzzle, advance, emptyPractice } = load('src/lib/practiceLog');
  const now = new Date('2026-12-30T00:00:00Z');
  const puzzle = dailyPuzzle(now);
  const daily = beginDaily(emptyPractice, now);
  const wrong = puzzle.choices.find(choice => choice.id !== puzzle.correct).id;
  const answered = advance(daily, daily.active, 'answer', wrong, now);
  const standalone = startPuzzle(answered, puzzle, now);
  practice.value = advance(standalone, puzzle.id, 'answer', puzzle.correct, now);
  const attempts = practice.value.attempts;
  assert.equal(practice.value.active, puzzle.id);
  button('Review this puzzle').onPress();
  assert.equal(routes[0].pathname, '/(tabs)/analyse');
  assert.equal(routes[0].params.open, puzzle.id);
  assert.equal(practice.value.active, daily.active);
  assert.equal(practice.value.attempts, attempts);
  assert.equal(attempts[daily.active].choice, wrong);
  assert.equal(attempts[puzzle.id].choice, puzzle.correct);
});

test('Progress opens the suggested activity, routes to weekly journal only with history and offers a bilingual alternative to a locked course', () => {
  const { state, course, routes, find, button } = renderProgress();
  assert.equal(button('Compare trading weeks'), undefined);
  button('Try a puzzle · Available funds').onPress();
  assert.equal(routes[0].pathname, '/puzzle');
  assert.equal(routes[0].params.code, 'AL11');
  state.wallet.history = [{ id: 'closed' }];
  button('Compare trading weeks').onPress();
  assert.equal(routes[1].pathname, '/portfolio');
  assert.equal(routes[1].params.section, 'journal');
  state.language = 'am';
  state.completed = lessons.slice(0, 10).map(item => item.id);
  find(node => node.icon === 'school-outline').onPress();
  assert.equal(routes[2].pathname, '/mini-lesson');
  assert.equal(routes[2].params.lang, 'am');
  assert.ok(Number(routes[2].params.number) <= 10);
  state.completed = lessons.map(item => item.id);
  course.value = { ...course.value, days: ['2026-12-27', '2026-12-28', '2026-12-31'] };
  assert.equal(find(node => node.type === 'certificate').am, true);
  assert.equal(find(node => node.accessibilityRole === 'progressbar').accessibilityValue.now, 3);
  assert.ok(find(node => node.children.includes('የሳምንቱን ግብ ደርሰዋል')));
});

test('the in-app Profile reminder skips pending, failed and completed days and opens one daily challenge', () => {
  const { emptyPractice, beginDaily, advance } = load('src/lib/practiceLog');
  const now = new Date();
  const log = { ready: false, value: emptyPractice, update: fn => { log.value = fn(log.value); } };
  const routes = [];
  const { PracticeReminder } = local({
    react: { createElement: (type, props) => ({ type, props }) },
    'react-native': { Pressable: 'press' }, 'expo-router': { router: { push: value => routes.push(value) } },
    '../lib/learnerRecords': { useLearnerRecord: () => log }, '../lib/usePracticeDay': { usePracticeDay: () => now },
    '../lib/workspace': { useWorkspace: () => ({ language: 'en' }) }, './design': {},
  })('src/components/PracticeReminder');
  assert.equal(PracticeReminder(), null);
  log.ready = true;
  log.error = 'failed';
  assert.equal(PracticeReminder(), null);
  log.error = '';
  PracticeReminder().props.onPress();
  assert.equal(log.value.active, beginDaily(emptyPractice, now).active);
  assert.equal(routes[0].params.open, 'daily');
  assert.equal(PracticeReminder().props.accessibilityLabel, 'Resume daily challenge');
  log.value = advance(log.value, log.value.active, 'answer', log.value.attempts[log.value.active].order[0]);
  assert.equal(PracticeReminder(), null);
});
