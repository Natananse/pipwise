const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const load = local();
const { lessons } = load('src/lib/lessons');
const { exercises } = load('src/lib/lessonExercises');
const { readingsFoundations } = load('src/lib/readingsFoundations');
const { readingsPractice } = load('src/lib/readingsPractice');
const { glossary } = load('src/lib/glossary');

test('the extended reading for every lesson has a distinct explanation and task in both languages', () => {
  const keys = [...Object.keys(readingsFoundations), ...Object.keys(readingsPractice)];
  assert.equal(keys.length, 83);
  assert.deepEqual(keys, Array.from(lessons, lesson => lesson.id));
  const readings = { ...readingsFoundations, ...readingsPractice };
  const seen = new Set();
  for (const { id, content } of lessons) {
    assert.ok(exercises[id]);
    const am = readings[id];
    assert.equal(content.length, 2);
    assert.equal(am.length, 2);
    for (const text of am) assert.match(text, /\p{Script=Ethiopic}/u, id);
    for (const text of content) assert.match(text, /[a-z]/i, id);
    for (const text of [content[0], am[0]]) {
      assert.ok(!seen.has(text), id);
      seen.add(text);
    }
  }
  assert.equal(new Set(glossary.map(([term]) => term)).size, glossary.length);
  assert.ok(glossary.length >= 23);
  for (const [term, id] of [['Mark', 'mark-price'], ['Profit factor', 'profit-factor']]) {
    const [, translation] = glossary.find(([name]) => name === term);
    assert.ok(exercises[id].intro.am.includes(translation));
    assert.ok(readings[id][0].includes(translation));
  }
});
