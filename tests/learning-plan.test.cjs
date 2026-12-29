const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const { lessons } = load('src/lib/lessons');
const { puzzles, puzzleByCode } = load('src/lib/puzzles');
const { openAttempt, act, initialProgress, getSeasonGate } = load('src/lib/lessonAttempts');
const { learningAction, learningGoals, weeklyGoal, targetDays } = load('src/lib/learningPlan');
const { earnedProgress, learningReport } = load('src/lib/learningEvents');
const { learningLabel } = load('src/lib/learningLabels');
const { courseTotals } = load('src/lib/progressSummary');
const { advance, beginDaily, emptyPractice, startPuzzle, validPractice } = load('src/lib/practiceLog');
const ids = lessons.map(lesson => lesson.id);
const today = new Date('2027-01-02T02:59:00+03:00');
const previous = new Date('2026-12-31T23:59:00Z');
const source = { practice: emptyPractice, course: initialProgress, history: [], completed: [], now: today, am: false, seasonAds: true };

function action(changes = {}, days = []) {
  return learningAction(learningGoals(days, 0, today), { ...source, ...changes });
}

test('the challenge is based on 30 distinct valid UTC days, with gaps allowed and a rolling weekly goal', () => {
  assert.equal(weeklyGoal, 3);
  assert.equal(targetDays, 30);
  const days = ['2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01', '2027-01-01',
    '2027-01-02', '2026-02-30', 'unknown'];
  const plan = learningGoals(days, 0, today);
  assert.equal(plan.done, 4);
  assert.equal(plan.active, weeklyGoal);
  assert.equal(plan.today, true);
  assert.equal(plan.best, 2);
  assert.equal(plan.xp, 20);
  const next = learningGoals(days.slice(0, 4), 0, new Date('2027-01-02T03:00:00+03:00'));
  assert.equal(next.active, 2);
  assert.equal(next.today, false);
  assert.equal(next.done, 4);
  const month = Array.from({ length: 31 }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0'));
  assert.equal(learningGoals(month.slice(2), 0, today).done, 29);
  const complete = learningGoals(month, 0, today);
  assert.equal(complete.done, 30);
  assert.equal(complete.days, 31);
  assert.equal(complete.best, 31);
  assert.equal(complete.xp, 155);
});

test('XP counts unique real lesson completions, first puzzle answers and saved reflections without scoring money, ads, taps or skipped trades', () => {
  let log = beginDaily(emptyPractice, previous);
  const trade = { id: 'closed', pnl: 999, journal: { answer: 'skip', reviewedAt: previous.toISOString() } };
  const totals = courseTotals([ids[0], ids[0], 'unknown'], { history: [trade], positions: [{}, {}] });
  const goal = (history, days = []) => learningGoals(earnedProgress(log, history, days).days, totals.lessons, today);
  assert.equal(goal([trade]).xp, 10);
  assert.equal(goal([trade]).done, 0);
  const key = log.active;
  const option = log.attempts[key].order[0];
  log = advance(log, key, 'answer', option, previous);
  log = advance(log, key, 'shared');
  log = advance(log, key, 'retry');
  log = advance(log, key, 'answer', option, today);
  // Dates with an offset also pass the existing persisted record validator.
  log.attempts[key].answered = '2027-01-01T02:59:00+03:00';
  assert.equal(validPractice(log), true);
  assert.equal(goal([trade]).today, false);
  assert.equal(goal([trade]).xp, 15);
  trade.journal.answer = 'yes';
  assert.equal(goal([trade], ['2026-12-31']).xp, 15);
  trade.journal.reviewedAt = today.toISOString();
  assert.equal(goal([trade], ['2026-12-31']).xp, 20);
  assert.equal(goal([], ['2026-12-31']).xp, 15);
});

test('learners can finish 30 different prompts with ads declined, no course credit and no repeated puzzles', () => {
  let practice = emptyPractice;
  const attempted = new Set();
  const days = [];
  for (let i = 0; i < targetDays; i++) {
    const now = new Date(Date.UTC(2026, 10, i + 1));
    const plan = learningGoals(days, 10, now);
    const input = { ...source, practice, completed: ids.slice(0, 10), now };
    const recommendation = learningAction(plan, input);
    assert.equal(recommendation.kind, 'puzzle');
    const code = recommendation.code;
    assert.ok(!attempted.has(code));
    attempted.add(code);
    practice = startPuzzle(practice, puzzleByCode(code), now);
    practice = advance(practice, code, 'answer', practice.attempts[code].order[0], now);
    days.push(now.toISOString().slice(0, 10));
  }
  assert.equal(learningGoals(earnedProgress(practice, []).days, 10, today).done, 30);
  assert.equal(action({ practice }, days).kind, 'daily');
  assert.equal(action({ practice, completed: ids.slice(0, 10) }).kind, 'daily');
});

test('the plan adapts to goals, resumes unfinished dailies and never requests a locked lesson', () => {
  assert.equal(action({ preferences: { experience: 'Complete beginner' } }).number, 1);
  assert.equal(action({ preferences: { goal: 'Learn financial markets' } }).kind, 'lesson');
  assert.equal(action({ preferences: { goal: 'Understand market analysis' } }).topic, 'Candles');
  assert.equal(action({ preferences: { goal: 'Practice trading' } }).topic, 'Available funds');
  const strategic = { preferences: { goal: 'Improve strategies' }, history: [{ id: 'closed' }] };
  assert.equal(action(strategic).kind, 'journal');
  assert.equal(action({ ...strategic, history: [{ journal: { answer: 'skip' } }] }).kind, 'puzzle');
  assert.equal(action({ ...strategic, practice: beginDaily(emptyPractice, previous) }).kind, 'daily');
  assert.equal(action(strategic, ['2027-01-01']).kind, 'daily');
  const locked = { preferences: { experience: 'Complete beginner' }, completed: ids.slice(0, 10),
    course: { ...initialProgress, seasonRewards: { 2: 1 } } };
  const saved = JSON.stringify(locked);
  assert.equal(action(locked).kind, 'puzzle');
  assert.equal(action({ ...locked, seasonAds: false }).number, 11);
  assert.equal(action({ ...locked, course: { ...initialProgress, seasonRewards: { 2: 2 } } }).number, 11);
  const am = action({ ...locked, am: true, preferences: { goal: 'Understand market analysis' } });
  assert.equal(am.kind, 'review');
  assert.equal(getSeasonGate(locked.course, am.number, locked.completed), null);
  assert.equal(JSON.stringify(locked), saved);
});

test('correcting a missed lesson prioritizes extra practice until the learner answers it correctly', () => {
  const id = ids[0];
  let course = openAttempt(initialProgress, 'course', id);
  const dispatch = (mode, round, operation) => { course = act(course, mode, id, round, operation, Math.random, previous); };
  dispatch('course', 1, { type: 'select', choice: course.course[id].order.find(c => c !== 'match') });
  dispatch('course', 1, { type: 'check', review: false });
  dispatch('course', 1, { type: 'retry' });
  dispatch('course', 2, { type: 'select', choice: 'match' });
  dispatch('course', 2, { type: 'check', review: false });
  const next = () => action({ completed: [id], course }, course.days);
  assert.equal(next().kind, 'review');
  assert.equal(next().number, 1);
  course = openAttempt(course, 'practice', id);
  dispatch('practice', 1, { type: 'select', choice: 'match' });
  dispatch('practice', 1, { type: 'check', review: true });
  assert.notEqual(next().kind, 'review');
  assert.equal(course.first[id], false);
});

test('Amharic progress uses localized topics and report text, with no private notes or identifiers', () => {
  let log = emptyPractice;
  for (const puzzle of puzzles) {
    assert.match(learningLabel(puzzle.topic, true), /[ሀ-፿]/);
    assert.equal(learningLabel(puzzle.topic, false), puzzle.topic);
    log = startPuzzle(log, puzzle, today);
    log = advance(log, puzzle.id, 'answer', puzzle.correct, today);
  }
  log.attempts.PW21.privateNote = 'learner@example.org';
  const report = learningReport(log, true);
  assert.match(report, /የትምህርት ሪፖርቴ/);
  assert.ok(report.includes(learningLabel(puzzles.at(-1).topic, true)));
  assert.doesNotMatch(report, /example|PW21|2027|Fees|Trade review/);
});
