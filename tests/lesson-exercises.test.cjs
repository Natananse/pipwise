const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/' + file + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, require: name => imports[name] });
  return module.exports;
}
const bank = load('lessons');
const content = load('lessonExercises');
const { lessons, lessonChapters } = bank;
const { exercises, firstSessionNumbers, courseLanguage } = content;
const engine = load('lessonAttempts', { './lessons': bank, './lessonExercises': content });
const { act, canFinish, canSubmit, completeLesson, coursePath, initialProgress, numericAnswer, openAttempt, result, suggestedReview, validProgress } = engine;
const check = { type: 'check', review: false };
const select = choice => ({ type: 'select', choice });
const input = (text, field = 0) => ({ type: 'input', text, field });
const stable = value => JSON.parse(JSON.stringify(value));
const ethiopic = /\p{Script=Ethiopic}/u;

const chapterIds = {
  'why-trade': 'why-people-trade realistic-expectations practice-first participants forex',
  'market-basics': 'base-quote bid-ask spreads pips long-short notional contract-size liquidity volatility market-hours',
  'read-charts': 'candles timeframes chart-types candle-body candle-wicks gaps swing-points trend support resistance',
  'technical-tools': 'moving-averages sma-ema rsi macd bollinger atr volume trend-lines breakouts false-breakouts',
  'risk-management': 'risk risk-budget position-size stop-targets risk-reward correlation leverage margin slippage drawdown',
  'trade-plans': 'hypothesis entry-conditions invalidation exit-rules sizing-plan economic-calendar premarket-check no-trade trade-journal review-checklist',
  psychology: 'mindset overconfidence loss-aversion revenge-trading fomo confirmation-bias patience routines fatigue uncertainty',
  'practice-lab': 'virtual-orders order-fees reserved-capital mark-price realized-pnl unrealized-pnl closing-shorts manual-targets journal-review series-review',
  'review-grow': 'win-rate average-payoff profit-factor expectancy sample-size backtesting forward-testing review-plan',
};

test('all 83 exercises retain canonical chapter membership, first-session IDs and five activity types', () => {
  assert.deepEqual(Array.from(lessonChapters, chapter => chapter.id), Object.keys(chapterIds));
  for (const chapter of lessonChapters) assert.deepEqual(Array.from(chapter.lessonIds), chapterIds[chapter.id].split(' '));
  assert.deepEqual(Object.keys(exercises), Array.from(lessons, x => x.id));
  assert.equal(lessons.length, 83);
  assert.deepEqual(Array.from(firstSessionNumbers), [3, 5, 9, 10, 16, 36, 38, 39, 67, 68, 71, 73]);
  assert.deepEqual([...new Set(Object.values(exercises).map(x => x.kind))].sort(), ['chart', 'choose', 'number', 'order', 'reflect']);
  assert.equal(lessons[1].title, 'What a practice win tells you');
  for (const n of [7, 13, 44, 66, 69, 82]) {
    const { solution } = exercises[lessons[n - 1].id];
    assert.match(solution.en, /legacy fixed/i);
    assert.match(solution.en, /synthetic/i);
    assert.match(solution.en, /live/i);
    assert.match(solution.am, /ምናባዊ/);
    assert.match(solution.am, /ቋሚ/);
    assert.match(solution.am, /ቀጥታ/);
  }
  assert.match(exercises['profit-factor'].solution.en, /denominator is zero.*undefined.*dash/);
  assert.equal(courseLanguage('am'), 'am');
  for (const lang of ['en', 'ar', 'fr', 'hi', 'es', 'pt', 'zh', 'id', 'sw']) assert.equal(courseLanguage(lang), 'en');
});

test('every title, explanation, question, solution, option, error explanation and unit has corresponding English and Amharic copy', () => {
  const unique = new Set();
  for (const [id, exercise] of Object.entries(exercises)) {
    const { titleAm, intro, prompt, solution, choices, fields, kind } = exercise;
    assert.match(titleAm, ethiopic);
    assert.equal(new Set(choices.map(x => x.id)).size, choices.length);
    assert.equal(choices.length, kind === 'order' ? 4 : kind === 'choose' || kind === 'chart' ? 3 : 0);
    for (const lang of ['en', 'am']) {
      assert.equal(new Set(choices.map(x => x.label[lang])).size, choices.length, id);
      assert.equal(new Set(choices.map(x => x.feedback[lang])).size, choices.length, id);
      for (const text of [intro, prompt, solution]) {
        assert.ok(text[lang].length >= 12, id);
        assert.ok(!unique.has(text[lang]), id);
        unique.add(text[lang]);
      }
    }
    for (const copy of [intro, prompt, solution, ...choices.flatMap(x => [x.label, x.feedback]), ...fields.map(x => x.label)]) {
      assert.ok(copy.en.trim() && copy.am.trim(), id);
      assert.doesNotMatch(copy.en, ethiopic);
      if (copy.en === copy.am) assert.match(copy.en, /^(?:[\d$+.−– ·:—,→]+|EMA|SMA|MACD)$/, id);
      else assert.match(copy.am, ethiopic, id);
    }
    assert.equal(kind === 'number', fields.length > 0);
    assert.ok(fields.every(x => Number.isFinite(x.expected)));
  }
  const glossary = load('glossary').glossary;
  assert.ok(glossary.length > 10);
  for (const [term, translatedTerm, definition, translatedDefinition] of glossary) {
    assert.ok(term && translatedTerm && definition && translatedDefinition);
    assert.match(translatedDefinition, ethiopic);
  }
});

test('bundled Ethiopic font maps every Ethiopic glyph in the course and glossary', () => {
  const font = fs.readFileSync('node_modules/@expo-google-fonts/noto-sans-ethiopic/500Medium/NotoSansEthiopic_500Medium.ttf');
  // Read Unicode format 12 groups directly. No system fonts, host tools or network.
  const ranges = [];
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const record = 12 + i * 16;
    if (font.toString('ascii', record, record + 4) !== 'cmap') continue;
    const cmap = font.readUInt32BE(record + 8);
    for (let j = 0; j < font.readUInt16BE(cmap + 2); j++) {
      const offset = cmap + font.readUInt32BE(cmap + 8 + j * 8);
      if (font.readUInt16BE(offset) !== 12) continue;
      for (let k = 0; k < font.readUInt32BE(offset + 12); k++) {
        const group = offset + 16 + 12 * k;
        ranges.push([font.readUInt32BE(group), font.readUInt32BE(group + 4), font.readUInt32BE(group + 8)]);
      }
    }
  }
  const files = ['src/app/(tabs)/learn.tsx', 'src/app/mini-lesson.tsx', 'src/lib/glossary.ts',
    'src/lib/readingsFoundations.ts', 'src/lib/readingsPractice.ts', 'src/components/reference.tsx',
    ...fs.readdirSync('src/lib').filter(x => /^(lesson|readings).*\.tsx?$/.test(x)).map(x => 'src/lib/' + x),
    ...fs.readdirSync('src/components').filter(x => /^Lesson.*\.tsx$/.test(x)).map(x => 'src/components/' + x)];
  const chars = new Set(files.flatMap(file => [...fs.readFileSync(file, 'utf8')].filter(x => ethiopic.test(x))));
  assert.ok(chars.size > 150);
  for (const c of chars) {
    const code = c.codePointAt(0);
    assert.ok(ranges.some(([first, last, glyph]) => first <= code && code <= last && glyph + code - first > 0), 'Missing glyph ' + c);
  }
});

function permutations(values) {
  if (!values.length) return [[]];
  return values.flatMap(value => permutations(values.filter(v => v !== value)).map(rest => [value, ...rest]));
}

test('the correct choices and ordered routine match the approved practical scenarios', () => {
  const expected = {
    1: 'Dollars for the importer, euros for the traveler', 2: 'It is still unknown', 3: '$0', 4: 'The candle cannot tell us',
    7: 'A seller asks 1.0852. Practice uses one simulated price.', 14: 'A was wider. They ended level.', 15: '16:00',
    16: '100–103 · 106 · 98', 18: 'Different lows, 97 and 104', 21: '3 points apart, continuity unknown', 22: '106',
    23: 'No, the second low fell', 24: '99.8–100.2', 25: 'The close is above the old area', 28: 'The prediction failed',
    32: 'The units differ, so we cannot tell', 33: 'Keep both original lows', 34: 'No, the close is below 100',
    35: 'Second close, 99', 39: 'Open positions in Portfolio', 41: 'Both quote in USD',
    47: 'The last completed bar closed above 100', 48: 'A close at 99', 49: 'Review it and close manually if leaving',
    52: 'Data age, idea and exit conditions', 53: 'Wait for the second close', 55: 'A only', 58: 'The last close broke my rule',
    59: 'Recover yesterday’s loss', 60: 'Nothing about the final price', 61: '101 → 100', 62: '10 decisions followed the rule',
    65: 'No, request both labels', 66: 'Inside PipWise, at a price that can move', 67: '−$0.23',
    69: 'The mark updates. Its source needs verification.', 78: '3, then a dash (—)', 80: 'Sideways ranges', 82: 'Your process on simulated data',
  };
  assert.equal(Object.values(exercises).filter(x => ['choose', 'chart'].includes(x.kind)).length, Object.keys(expected).length);
  for (const [n, label] of Object.entries(expected)) {
    const { id } = lessons[n - 1];
    const { choices } = exercises[id];
    assert.equal(choices.find(choice => choice.id === 'match').label.en, label, id);
  }
  assert.deepEqual(Array.from(exercises.routines.choices, x => x.id), ['source', 'observe', 'plan', 'review']);
  assert.deepEqual(Array.from(lessons.filter(x => exercises[x.id].kind === 'reflect'), x => x.id),
    ['hypothesis', 'trade-journal', 'mindset', 'backtesting', 'review-plan']);
});

test('new attempts can generate every permutation and reopening does not consume another random draw', () => {
  for (const id of ['order-fees', 'routines']) {
    const keys = Array.from(exercises[id].choices, x => x.id);
    const seen = new Set();
    function visit(draws, count) {
      if (count > 1) {
        for (let i = 0; i < count; i++) visit([...draws, i / count], count - 1);
        return;
      }
      const state = openAttempt(initialProgress, 'course', id, () => draws.shift());
      seen.add(state.course[id].order.join());
      assert.equal(openAttempt(state, 'course', id, () => assert.fail('reshuffled on reopen')), state);
    }
    visit([], keys.length);
    assert.deepEqual(seen, new Set(permutations(keys).map(answers => answers.join())));
  }
});

test('every order of every choice grades the stable ID, including all ordered-step permutations', () => {
  for (const [id, ex] of Object.entries(exercises)) {
    if (!ex.choices.length) continue;
    const ids = Array.from(ex.choices, x => x.id);
    const state = openAttempt(initialProgress, 'course', id, () => .9);
    const original = state.course[id];
    for (const order of permutations(ids)) {
      const course = { [id]: { ...original, order, step: id === 'chart-types' ? 1 : 0 } };
      const shuffled = { ...state, course };
      assert.equal(validProgress(shuffled), true, id);
      if (ex.kind === 'order') {
        for (const answers of permutations(ids)) {
          assert.equal(result(id, { ...course[id], answers, checked: true }), answers.join() === ids.join());
        }
      } else {
        for (const choice of order) {
          const selected = act(shuffled, 'course', id, 1, select(choice));
          const restored = stable(selected);
          assert.deepEqual(restored.course[id].order, order);
          assert.equal(result(id, restored.course[id]), null, id);
          const submitted = act(restored, 'course', id, 1, check);
          assert.equal(result(id, submitted.course[id]), choice === 'match', id);
          assert.equal(submitted.first[id], choice === 'match');
          assert.equal(act(submitted, 'course', id, 1, check), submitted);
          assert.equal(act(submitted, 'course', id, 1, select('match')), submitted);
        }
      }
    }
    assert.deepEqual(Array.from(original.order), ids);
  }
});

const numbers = {
  5: [54], 6: [150, 450], 8: [.0002, 0], 9: [2, 2], 10: [-2, 2], 11: [150000, 1000], 12: [500], 13: [60],
  17: [100, 109, 95, 104], 19: [6, 9], 20: [7], 26: [102, 105], 27: [105, 103.33], 29: [2, .5], 30: [8, 2],
  31: [3, 8], 36: [101], 37: [10], 38: [1, 2], 40: [2], 42: [1, 10], 43: [.1], 44: [2], 45: [525, 5],
  50: [1000.2], 51: [.3], 57: [100, 50], 64: [10], 68: [8914.78, 9999.78], 70: [2.6], 71: [.8], 72: [6.71],
  73: [-.5], 74: [-3], 75: [60], 76: [40], 77: [8, -4], 79: [1],
};

test('all numeric tasks accept their worked answers and reject a wrong sign, amount or missing zero', () => {
  assert.equal(Object.values(exercises).filter(x => x.kind === 'number').length, Object.keys(numbers).length);
  for (const [n, expected] of Object.entries(numbers)) {
    const id = lessons[Number(n) - 1].id;
    const { fields } = exercises[id];
    assert.equal(fields.length, expected.length, id);
    const correct = { round: 1, step: n === '73' ? 2 : 0, order: [], checked: true, answers: expected.map(v => String(v).replace('.', ',').replace('-', '−')) };
    assert.ok(result(id, correct), id);
    for (let j = 0; j < fields.length; j++) {
      assert.ok(engine.matchesField(String(fields[j].expected), fields[j]));
      for (const wrong of ['', String(-expected[j] || 1), String(expected[j] + .01)]) {
        const attempt = stable(correct);
        attempt.answers[j] = wrong;
        assert.equal(result(id, attempt), false, id);
      }
    }
  }
  assert.equal(numericAnswer(' −0,00 '), -0);
  assert.equal(numericAnswer('+0,75'), .75);
  assert.equal(numericAnswer('-.50'), -.5);
  for (const text of ['', ' ', '0.', '0,', '1,2.3', '1 000', '2e3', 'Infinity', '0x10', 'NaN', '--2', '0%', '$2']) {
    assert.equal(numericAnswer(text), null, text);
  }
  const cash = exercises['reserved-capital'].fields[0];
  assert.ok(engine.matchesField('8914.783', cash));
  assert.equal(engine.matchesField('8914.789', cash), false, 'must round to the same cents');
  assert.equal(engine.matchesField('0', exercises.spreads.fields[0]), false);
});

test('the entire course can be completed across restarts with no credit for unsubmitted answers or reflections in accuracy', () => {
  let saved = [];
  let state = initialProgress;
  for (const [index, lesson] of lessons.entries()) {
    const id = lesson.id;
    const ex = exercises[id];
    assert.equal(coursePath(saved).next.id, id);
    state = openAttempt(state, 'course', id);
    assert.equal(canSubmit(id, state.course[id]), false);
    const send = action => { state = act(state, 'course', id, 1, action); };
    if (id === 'chart-types') send({ type: 'step', next: 1 });
    if (ex.kind === 'number') {
      if (id === 'manual-targets') {
        send({ type: 'step', next: 2 });
        assert.equal(state.course[id].step, 0);
        send({ type: 'step', next: 1 });
        send({ type: 'step', next: 2 });
      }
      numbers[index + 1].forEach((answer, field) => send(input(String(answer), field)));
    } else if (ex.kind === 'order') {
      send(select('review'));
      send({ type: 'undo' });
      ex.choices.forEach(c => send(select(c.id)));
    } else if (ex.kind === 'reflect') {
      send(input('  '));
      assert.equal(canSubmit(id, state.course[id]), false);
      send(input('Review three closes by Friday.'));
    } else send(select('match'));
    assert.equal(canSubmit(id, state.course[id]), true, id);
    assert.equal(completeLesson(state, saved, id), saved);
    state = stable(state);
    assert.equal(validProgress(state), true, id);
    send(check);
    assert.equal(canFinish(id, state.course[id]), true, id);
    assert.equal(state.first[id], ex.kind === 'reflect' ? undefined : true, id);
    saved = completeLesson(state, saved, id);
    assert.equal(completeLesson(state, saved, id), saved);
    assert.equal(saved.length, index + 1);
  }
  assert.equal(coursePath(saved).next, undefined);
  assert.equal(validProgress(stable(state)), true);
});

test('legacy completion and bookmarks do not manufacture scores or dates, reopen out-of-order reviews or unlock a later chapter', () => {
  const saved = ['why-people-trade', 'forex', 'earlier-extra', 'forex'];
  const bookmarks = ['forex', 'earlier-extra'];
  const legacy = { completed: saved, bookmarks };
  const path = coursePath(legacy.completed);
  assert.equal(path.count, 2);
  assert.equal(path.unlocked('forex'), true);
  assert.equal(path.unlocked('candles'), false);
  assert.equal(path.next.id, 'realistic-expectations');
  const state = openAttempt(initialProgress, 'course', 'forex');
  assert.equal(state.days, undefined);
  assert.equal(validProgress(stable(state)), true);
  const entered = act(state, 'course', 'forex', 1, input('54'));
  const review = act(entered, 'course', 'forex', 1, { type: 'check', review: true });
  assert.equal(review.first.forex, undefined);
  assert.equal(completeLesson(review, saved, 'forex'), saved);
  assert.deepEqual(legacy, { completed: ['why-people-trade', 'forex', 'earlier-extra', 'forex'], bookmarks: ['forex', 'earlier-extra'] });
});

test('UTC days deduplicate valid checks across practice, review and retries while first mistakes remain eligible for follow-up', () => {
  const id = 'order-fees';
  const end = new Date('2026-12-12T23:59:59Z');
  const next = new Date('2026-12-13T00:00:01Z');
  let state = openAttempt(initialProgress, 'course', id);
  const send = (mode, round, action, now) => { state = act(state, mode, id, round, action, () => .4, now); };
  send('course', 1, check, end);
  assert.equal(state.days, undefined);
  send('course', 1, select('one'), end);
  send('course', 1, check, end);
  const restored = stable(state);
  assert.equal(openAttempt(restored, 'course', id), restored);
  assert.equal(validProgress(restored), true);
  assert.equal(completeLesson(restored, [], id).length, 0, 'a locked lesson cannot advance');
  send('course', 1, { type: 'retry' }, end);
  send('course', 1, select('one'), end);
  assert.equal(state.course[id].answers.length, 0, 'a stale tap cannot change the next attempt');
  send('course', 2, select('match'), end);
  send('course', 2, check, end);
  assert.deepEqual(Array.from(state.days), ['2026-12-12']);
  assert.equal(state.first[id], false);
  assert.equal(suggestedReview(state).id, id);
  state = openAttempt(state, 'practice', id);
  send('practice', 1, select('match'), next);
  send('practice', 1, check, next);
  assert.equal(suggestedReview(state), undefined);
  assert.deepEqual(Array.from(state.days), ['2026-12-12', '2026-12-13']);
  assert.deepEqual(stable(state.first), { [id]: false });
  for (const days of [['2026-02-30'], ['2026-10-01', '2026-10-01'], [null], ['']]) assert.equal(validProgress({ ...state, days }), false);
  assert.equal(validProgress({ ...state, course: { [id]: { ...state.course[id], order: ['one', 'one', 'gross'] } } }), false);
  assert.equal(validProgress({ ...state, practice: { [id]: { ...state.practice[id], answers: ['bogus'] } } }), false);
});
