const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const moduleOutput = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/lessons.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: moduleOutput, exports: moduleOutput.exports });
const { lessons, lessonChapters, startQuiz } = moduleOutput.exports;

test('the advertised challenge has exactly 83 distinct lessons and preserves earlier saved IDs', () => {
  assert.equal(lessons.length, 83);
  assert.equal(new Set(lessons.map(lesson => lesson.id)).size, 83);
  for (const lesson of lessons) {
    assert.match(lesson.id, /^[a-z][a-z0-9-]+$/);
    assert.ok(lesson.title.trim().length > 5, `${lesson.id} needs a descriptive title`);
  }
  for (const savedId of ['forex', 'candles', 'risk', 'trend', 'mindset']) {
    assert.ok(lessons.some(lesson => lesson.id === savedId), `${savedId} must retain saved completion and bookmarks`);
  }
});

test('nine ordered chapters contain every lesson exactly once with matching metadata', () => {
  assert.equal(lessonChapters.length, 9);
  assert.equal(new Set(lessonChapters.map(chapter => chapter.id)).size, 9);
  const membership = new Map();
  const orderedIds = [];
  for (const chapter of lessonChapters) {
    assert.ok(chapter.title.trim());
    assert.ok(chapter.lessonIds.length > 0);
    assert.equal(new Set(chapter.lessonIds).size, chapter.lessonIds.length);
    for (const id of chapter.lessonIds) {
      const lesson = lessons.find(item => item.id === id);
      assert.ok(lesson, `Chapter ${chapter.id} references missing lesson ${id}`);
      assert.equal(lesson.chapterId, chapter.id);
      assert.equal(lesson.category, chapter.category);
      membership.set(id, (membership.get(id) || 0) + 1);
      orderedIds.push(id);
    }
  }
  assert.equal(membership.size, 83);
  for (const lesson of lessons) assert.equal(membership.get(lesson.id), 1);
  assert.equal(JSON.stringify(orderedIds), JSON.stringify(lessons.map(lesson => lesson.id)));
});

test('every lesson contains a substantive explanation, practice prompt, and a usable quiz', () => {
  const explanations = new Set();
  for (const lesson of lessons) {
    assert.ok(Number.isInteger(lesson.minutes) && lesson.minutes > 0, `${lesson.id} has invalid duration`);
    assert.ok(lesson.description.trim().length >= 20, `${lesson.id} needs a practice description`);
    assert.ok(lesson.content.length >= 2, `${lesson.id} needs explanation and practice content`);
    assert.ok(lesson.content[0].trim().length >= 100, `${lesson.id} explanation is too short`);
    explanations.add(lesson.content[0].trim());
    for (const paragraph of lesson.content) {
      assert.equal(typeof paragraph, 'string');
      assert.ok(paragraph.trim().length >= 20, `${lesson.id} has empty or placeholder content`);
    }
    assert.ok(lesson.question.trim().length >= 15, `${lesson.id} needs a usable question`);
    assert.equal(lesson.answers.length, 3);
    assert.equal(new Set(lesson.answers.map(answer => answer.trim().toLowerCase())).size, 3, `${lesson.id} has duplicate answers`);
    for (const answer of lesson.answers) {
      assert.equal(typeof answer, 'string');
      assert.ok(answer.trim().length >= 3, `${lesson.id} has an empty answer`);
    }
    assert.ok(Number.isInteger(lesson.correct) && lesson.correct >= 0 && lesson.correct < lesson.answers.length, `${lesson.id} has an invalid correct-answer index`);
  }
  assert.equal(explanations.size, lessons.length, 'Lessons must not reuse the same explanation as filler');
  assert.ok(new Set(lessons.map(lesson => lesson.correct)).size > 1, 'Correct answers should not always occupy one position');
});

test('the question bank avoids cycling answer keys and shuffling preserves every correct choice', () => {
  const keys = lessons.map(lesson => lesson.correct);
  for (let period = 1; period <= 9; period++) {
    assert.ok(keys.some((key, i) => i >= period && key !== keys[i - period]), `Repeated period ${period}`);
  }
  for (const lesson of lessons) {
    const original = Array.from(lesson.answers);
    const permutations = new Set();
    for (const first of [0, 0.4, 0.8]) for (const second of [0, 0.8]) {
      const draws = [first, second];
      const quiz = startQuiz(lesson, () => draws.shift());
      permutations.add(quiz.order.join(''));
      assert.deepEqual(Array.from(quiz.order).sort(), [0, 1, 2]);
      assert.equal(quiz.lesson, lesson);
      assert.deepEqual(Array.from(lesson.answers), original, 'opening a quiz must not mutate the bank');
    }
    assert.equal(permutations.size, 6, lesson.id);
  }
});

test('worked examples grade price moves, candles, indicators, risk, fees and account results correctly', () => {
  const expected = {
    forex: '1.08 US dollars', 'base-quote': 'The US dollar', 'bid-ask': '1.09', spreads: '$0.05', pips: '5 pips',
    'long-short': '$79.50', notional: '$1,000', 'contract-size': '500 euros',
    candles: '100 and 103', timeframes: '105', 'candle-body': '3 points', 'candle-wicks': '5 points',
    gaps: '101 to 104', 'swing-points': '101, 105, 103', trend: 'An uptrend',
    'moving-averages': '102', 'sma-ema': '102', rsi: '50 points', macd: '1 point', atr: '8 points',
    risk: '$100', 'risk-budget': '$90', 'position-size': 'A $4 gain', 'stop-targets': 'Stop at $79, target at $82',
    'risk-reward': '2 to 1', leverage: '$2,000', slippage: '$0.05 worse for the buyer', drawdown: '10%',
    'sizing-plan': '$2,000.40', 'order-fees': 'A $0.40 loss', 'reserved-capital': '$8,999.80',
    'realized-pnl': '$49.19', 'unrealized-pnl': '$10,004.80', 'closing-shorts': 'A $10 gain',
    'win-rate': '50%', 'average-payoff': '$20', 'profit-factor': '2.0', expectancy: '$3.00',
  };
  for (const [id, answer] of Object.entries(expected)) {
    const lesson = lessons.find(item => item.id === id);
    assert.equal(lesson.answers[lesson.correct], answer, id);
  }
});

test('simulator explanations distinguish moving marks from legacy quotes and automatic execution', () => {
  const explain = id => lessons.find(lesson => lesson.id === id).content[0];
  assert.doesNotMatch(JSON.stringify(lessons), /fixed[- ](?:sample|quote)|quotes remain fixed|lacks a finite denominator/i);
  assert.match(explain('mark-price'), /moving simulated quote/i);
  assert.match(explain('virtual-orders'), /simulated quote at confirmation/i);
  assert.match(explain('manual-targets'), /manual exit/i);
  assert.match(explain('risk'), /both fees.*equity before the order/i);
  assert.match(explain('order-fees'), /0\.02%.*entry.*0\.02%.*exit/);
  assert.match(explain('profit-factor'), /denominator is zero/i);
});
