const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const { proPlans, proPreview, formatPlanPrice, annualComparison } = load('src/lib/proPlans');
const { resolveProAccess } = load('src/server/proEntitlement');
const { weeklyInsights } = load('src/lib/weeklyInsights');
const { emptyPractice, advance, startPuzzle } = load('src/lib/practiceLog');
const { puzzleByCode } = load('src/lib/puzzles');
const now = new Date('2027-01-04T00:02:00Z');

test('reference prices compare independently in birr and US cents without a purchase or trial', () => {
  assert.equal(formatPlanPrice(proPlans.monthly), 'ETB 299  ·  US$3.99');
  assert.equal(formatPlanPrice(proPlans.yearly), 'ETB 2,499  ·  US$29.99');
  assert.equal(annualComparison('monthly'), 'ETB 3,588  ·  US$47.88');
  assert.equal(annualComparison('yearly'), 'ETB 1,089  ·  US$17.89');
  assert.deepEqual(structuredClone(proPreview), { access: { tier: 'free' }, billing: 'unavailable' });
  assert.equal(Object.isFrozen(proPreview.access), true);
  assert.equal(Object.isFrozen(proPreview), true);
});

test('server policy defaults to free and requires a current verified window for the same account', () => {
  const valid = { state: 'active', plan: 'yearly', accountId: 'a', startsAt: 1000, accessUntil: 2000 };
  assert.equal(resolveProAccess('a').tier, 'free');
  for (const id of [undefined, '', 'b']) assert.equal(resolveProAccess(id, valid, 1500).tier, 'free');
  for (const input of [{ tier: 'pro' }, { plan: 'monthly' }, { receipt: 'unverified', pro: true }])
    assert.equal(resolveProAccess('a', input, 1500).tier, 'free');
  for (const patch of [
    { plan: 'unknown' }, { startsAt: NaN }, { accessUntil: Infinity }, { startsAt: -10 },
    { accessUntil: 500 }, { accessUntil: '2000' }, { startsAt: 1501 },
    ...['pending', 'paused', 'refunded', 'expired', 'revoked', 'unknown'].map(state => ({ state })),
  ]) assert.equal(resolveProAccess('a', { ...valid, ...patch }, 1500).tier, 'free');
  for (const time of [999, 2000, 2001, NaN]) assert.equal(resolveProAccess('a', valid, time).tier, 'free');
  for (const state of ['active', 'grace', 'cancelled']) {
    for (const plan of ['yearly', 'monthly']) {
      const record = { ...valid, state, plan };
      assert.deepEqual(structuredClone(resolveProAccess('a', record, 1000)), { tier: 'pro', plan, accessUntil: 2000 });
      assert.equal(resolveProAccess('a', record, 1999).tier, 'pro');
      assert.equal(resolveProAccess('a', record, 2000).tier, 'free');
    }
  }
});

function answered(log, when, answer, daily = false) {
  const date = new Date(when);
  const next = startPuzzle(log, puzzleByCode('PW21'), date, daily ? when.slice(0, 10) : undefined);
  return advance(next, next.active, 'answer', answer, date);
}

test('weekly comparisons count UTC days once across year boundaries and skip incomplete, old and future data', () => {
  let log = answered(emptyPractice, '2026-12-21T23:59:59Z', 'gross', true);
  log = answered(log, '2026-12-22T00:00:00Z', 'net', true);
  log = answered(log, '2026-12-28T23:59:59Z', 'net', true);
  log = answered(log, '2026-12-29T00:00:00Z', 'net');
  log = answered(log, '2027-01-03T23:59:59Z', 'gross', true);
  log = answered(log, '2027-01-05T00:00:00Z', 'gross', true);
  log = startPuzzle(log, puzzleByCode('PW51'), now);
  const lessons = ['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-05'];
  const history = ['yes', 'none', 'changed', 'skip'].map((answer, i) => ({
    journal: { answer, reviewedAt: i === 3 ? '2027-01-01' : '2027-01-04T02:59:59+03:00', note: 'private text' },
  }));
  const snapshot = JSON.stringify([log, lessons, history]);
  const result = weeklyInsights(log, lessons, history, now);
  assert.deepEqual(structuredClone(result), {
    previous: { active: 2, answered: 2, correct: 2, reviews: 0 },
    current: { active: 3, answered: 2, correct: 1, reviews: 3 },
    reviewKey: 'daily-2027-01-03',
  });
  assert.equal(JSON.stringify([log, lessons, history]), snapshot);
  assert.doesNotMatch(JSON.stringify(result), /private text/);
  const tomorrow = weeklyInsights(log, lessons, history, new Date('2027-01-05T00:00:00Z'));
  assert.equal(tomorrow.current.active, 3);
  assert.equal(tomorrow.previous.active, 2);
  assert.equal(tomorrow.reviewKey, 'daily-2027-01-05');
});

test('a corrected puzzle keeps its original first-try score and stops prompting for another review', () => {
  let log = answered(emptyPractice, '2027-01-04T00:00:00Z', 'one');
  log = advance(log, log.active, 'retry');
  log = advance(log, log.active, 'answer', 'net', now);
  const result = weeklyInsights(log, undefined, [], now);
  assert.equal(result.reviewKey, undefined);
  assert.equal(result.current.correct, 0);
  assert.equal(result.current.answered, 1);
});

function preview({ am = false, log = emptyPractice, error = '', ready = true, canGoBack = true } = {}) {
  const calls = [];
  let selected, tree;
  const practice = {
    value: log, ready, error,
    retry() { calls.push('retry'); },
    update(fn) { practice.value = fn(practice.value); calls.push('exercise'); },
  };
  const react = {
    createElement(type, props, ...children) {
      return typeof type === 'function' ? type(props) : { type, props: props || {}, children };
    },
    useState(initial) { selected ??= initial; return [selected, id => { selected = id; }]; },
  };
  const Screen = local({
    react: { default: react, ...react },
    'react-native': { StyleSheet: { create: styles => styles }, Pressable: 'Pressable', View: 'View' },
    'expo-router': { router: {
      push: path => calls.push(['push', path]), dismissTo: path => calls.push(['dismissTo', path]),
      canGoBack: () => canGoBack, back: () => calls.push('back'), replace: path => calls.push(['replace', path]),
    } },
    '../components/design': { AppButton: 'AppButton', IconButton: 'IconButton', LoadingState: 'LoadingState', Label: 'Label' },
    '../components/reference': { ReferenceScreen: 'Screen', ReferenceCard: 'Card', referenceColors: {} },
    '../lib/workspace': { useWorkspace: () => ({ language: am ? 'am' : 'en', wallet: { history: [] } }) },
    '../lib/learnerRecords': { useLearnerRecord: () => practice },
    '../lib/lessonProgress': { useLessonProgress: () => ({ ready: true, value: { days: [] } }) },
    '../lib/usePracticeDay': { usePracticeDay: () => now },
  })('src/app/pro').default;
  function nodes(element) {
    if (Array.isArray(element)) return element.flatMap(nodes);
    if (!element?.props) return [];
    return [element, ...element.children.flatMap(nodes)];
  }
  const button = label => {
    const item = nodes(tree).find(node => node.props.label === label || node.props.accessibilityLabel === label);
    assert.ok(item, label);
    return item.props;
  };
  tree = Screen();
  return {
    button, calls, practice, text: () => JSON.stringify(tree),
    press(label) { button(label).onPress(); tree = Screen(); },
  };
}

test('both languages offer accessible price comparison with no account, reward or checkout writes', () => {
  for (const am of [false, true]) {
    const h = preview({ am, canGoBack: !am });
    assert.match(h.text(), am ? /ክፍያ አይጠየቁም/ : /subscriptions are unavailable/);
    const month = (am ? 'በወር' : 'Monthly') + ', ETB 299  ·  US$3.99';
    const year = (am ? 'በዓመት' : 'Yearly') + ', ETB 2,499  ·  US$29.99';
    assert.equal(h.button(month).accessibilityRole, 'radio');
    assert.equal(h.button(month).accessibilityState.checked, true);
    assert.match(h.text(), /US\$47.88/);
    h.press(year);
    assert.equal(h.button(year).accessibilityState.checked, true);
    assert.equal(h.button(month).accessibilityState.checked, false);
    assert.match(h.text(), /US\$17.89/);
    assert.doesNotMatch(h.text(), /https?:|subscribe now|free trial|purchase|checkout/i);
    assert.deepEqual(h.calls, []);
    assert.equal(h.practice.value, emptyPractice);
    h.press(am ? 'ተመለስ' : 'Back');
    assert.deepEqual(h.calls, [am ? ['replace', '/profile'] : 'back']);
  }
});

test('weekly preview suggests a daily challenge, the exact missed attempt, or a replay based on the learner', () => {
  const fresh = preview();
  fresh.press('Try daily challenge');
  assert.match(fresh.practice.value.active, /^daily-/);
  const right = answered(emptyPractice, '2027-01-02T00:00:00Z', 'net');
  const missed = answered(right, '2027-01-03T00:00:00Z', 'gross', true);
  const resume = preview({ log: { ...missed, active: right.active } });
  resume.press('Review the puzzle');
  assert.deepEqual(resume.calls, ['exercise', ['push', '/(tabs)/analyse']]);
  assert.equal(resume.practice.value.active, 'daily-2027-01-03');
  assert.equal(resume.practice.value.attempts, missed.attempts);
  const replay = preview({ log: right });
  replay.press('Try decision replay');
  assert.deepEqual(replay.calls, [['push', '/replay']]);
});

test('a failed activity read offers retry and never reports zero progress', () => {
  const h = preview({ error: 'disk unavailable' });
  assert.doesNotMatch(h.text(), /0\/7|Try daily challenge/);
  h.press('Retry review');
  assert.deepEqual(h.calls, ['retry']);
  assert.match(preview({ ready: false }).text(), /LoadingState/);
});
