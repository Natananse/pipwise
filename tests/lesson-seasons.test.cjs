const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const load = local();
const { lessons } = load('src/lib/lessons');
const { act, coursePath, initialProgress, openAttempt, validProgress } = load('src/lib/lessonAttempts');
const completed = n => lessons.slice(0, n).map(lesson => lesson.id);

test('all 83 lessons open in sequence without viewing ads and all are free to practice', () => {
  for (let index = 0; index < lessons.length; index++) {
    const path = coursePath(completed(index));
    const { id } = lessons[index];
    assert.equal(path.next.id, id);
    assert.equal(path.unlocked(id), true);
    assert.ok(openAttempt(initialProgress, 'practice', id).practice[id]);
  }
});

test('lesson record validation rejects invalid earned counts and season keys without rejecting legacy data', () => {
  assert.equal(validProgress(initialProgress), true);
  assert.equal(validProgress({ ...initialProgress, seasonRewards: { 2: 2, 3: 1 } }), true);
  for (const seasonRewards of [null, [], '2', 1, { 1: 2 }, { 10: 1 }, { '02': 2 }, { '3.5': 2 },
    { 2: 0 }, { 2: 3 }, { 2: '1' }, { 2: 1.5 }, { 2: null }, { 2: true }]) {
    assert.equal(validProgress({ ...initialProgress, seasonRewards }), false);
  }
});

test('legacy season data stays scoped to its owner and survives free practice', async () => {
  const storage = new Map();
  const { createRecord } = local({
    './learnerStorage': {
      readLearnerData: async (scope, key) => storage.get(scope + key) ?? null,
      saveLearnerData: async (scope, key, value) => storage.set(scope + key, value),
    },
  })('src/lib/learnerRecord');
  let active = true;
  const restore = async scope => {
    const record = createRecord(scope, 'lessons.v1', initialProgress, validProgress, () => active);
    await record.retry();
    assert.equal(record.snapshot().ready, true);
    return record;
  };
  const first = await restore('demo');
  first.update(previous => ({ ...previous, seasonRewards: { 2: 1 } }));
  first.update(previous => openAttempt(previous, 'practice', lessons[0].id));
  first.update(previous => act(previous, 'practice', lessons[0].id, 1, { type: 'select', choice: 'match' }));
  active = false;
  first.update(() => initialProgress);
  active = true;
  const resumed = await restore('demo');
  assert.equal(resumed.snapshot().value.seasonRewards[2], 1);
  assert.equal((await restore('other')).snapshot().value.seasonRewards, undefined);
  assert.ok(resumed.snapshot().value.practice[lessons[0].id]);
});

test('a stalled learner read is retryable and a late empty result cannot erase a saved credit', async () => {
  const stalled = Promise.withResolvers();
  const saved = { ...initialProgress, seasonRewards: { 2: 1 } };
  let timeout;
  let reads = 0;
  const { createRecord } = local({
    './learnerStorage': {
      readLearnerData: () => ++reads === 1 ? stalled.promise : Promise.resolve(JSON.stringify(saved)),
      saveLearnerData: () => assert.fail('never write defaults over unread progress'),
    },
  }, { setTimeout: fn => { timeout = fn; return 1; }, clearTimeout() {} })('src/lib/learnerRecord');
  const record = createRecord('demo', 'lessons.v1', initialProgress, validProgress);
  const first = record.retry();
  timeout();
  await first;
  assert.equal(record.snapshot().ready, false);
  assert.ok(record.snapshot().error);
  record.update(() => saved);
  await record.retry();
  stalled.resolve(null);
  await new Promise(setImmediate);
  assert.equal(record.snapshot().value.seasonRewards[2], 1);
  assert.equal(record.snapshot().error, '');
});

test('legacy records preserve pending and failed saves across reopens and retry the same data', async () => {
  let disk = null;
  const stalled = Promise.withResolvers();
  let timeout;
  let attempts = 0;
  const { createRecord } = local({
    './learnerStorage': {
      readLearnerData: async () => disk,
      saveLearnerData: async (_, __, text) => {
        attempts++;
        if (attempts === 1) await stalled.promise;
        disk = text;
      },
    },
  }, { setTimeout: fn => { timeout = fn; return 1; }, clearTimeout() {} })('src/lib/learnerRecord');
  const create = () => createRecord('demo', 'lessons.v1', initialProgress, validProgress);
  const record = create();
  await record.retry();
  record.update(p => ({ ...p, seasonRewards: { 2: 1 } }), { confirmSave: true });
  assert.equal(attempts, 1);
  assert.equal(record.snapshot().saving, true);
  await record.retry();
  assert.equal(attempts, 1);
  timeout();
  await new Promise(setImmediate);
  assert.equal(record.snapshot().saving, false);
  assert.ok(record.snapshot().error);
  assert.equal(record.snapshot().value.seasonRewards[2], 1);
  stalled.reject(new Error('write failed'));
  await record.retry();
  assert.equal(record.snapshot().saving, false);
  assert.equal(record.snapshot().error, '');
  const restarted = create();
  await restarted.retry();
  assert.equal(restarted.snapshot().value.seasonRewards[2], 1);
});
