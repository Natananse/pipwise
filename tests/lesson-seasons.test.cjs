const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const load = local();
const { lessons } = load('src/lib/lessons');
const { act, getSeasonGate, grantSeasonReward, initialProgress, openAttempt, validProgress } = load('src/lib/lessonAttempts');
const completed = n => lessons.slice(0, n).map(lesson => lesson.id);

test('the first ten lessons are free and each later season needs two distinct earns, including 81–83', () => {
  let progress = initialProgress;
  for (let n = 1; n <= 10; n++) assert.equal(getSeasonGate(progress, n, []), null);
  for (let season = 2; season <= 9; season++) {
    const first = (season - 1) * 10 + 1;
    const last = Math.min(83, season * 10);
    const saved = completed(first - 1);
    const gate = { season, first, last, eligible: true, earned: 0 };
    for (let n = first; n <= last; n++) assert.deepEqual({ ...getSeasonGate(progress, n, saved) }, gate);
    assert.equal(grantSeasonReward(progress, season, 1, saved), progress);
    const one = grantSeasonReward(progress, season, 0, saved);
    assert.deepEqual({ ...getSeasonGate(one, last, saved) }, { ...gate, earned: 1 });
    assert.equal(grantSeasonReward(one, season, 0, saved), one);
    assert.equal(grantSeasonReward(one, season + 1, 0, saved), one);
    progress = grantSeasonReward(one, season, 1, saved);
    assert.equal(grantSeasonReward(progress, season, 1, saved), progress);
    assert.equal(validProgress(progress), true);
    for (let n = 1; n <= last; n++) assert.equal(getSeasonGate(progress, n, saved), null);
  }
  assert.equal(Object.keys(progress.seasonRewards).length, 8);
  assert.equal(grantSeasonReward(progress, 10, 0, completed(83)), progress);
  assert.equal(initialProgress.seasonRewards, undefined);
});

test('a missing prerequisite cannot be replaced by repeated, unknown or out-of-order credits', () => {
  const saved = [...completed(9), lessons[0].id, 'unknown', lessons[26].id];
  const attempted = openAttempt(initialProgress, 'course', lessons[9].id);
  const practiced = openAttempt(attempted, 'practice', lessons[10].id);
  assert.equal(getSeasonGate(practiced, 11, saved).eligible, false);
  assert.equal(grantSeasonReward(practiced, 2, 0, saved), practiced);
  assert.equal(getSeasonGate(practiced, 11, completed(10)).eligible, true);
  for (const invalid of [0, 1, 2.5, '2', 10, Infinity, NaN]) {
    assert.equal(grantSeasonReward(practiced, invalid, 0, completed(10)), practiced);
  }
});

test('existing course attempts and migrated completions preserve access only to the seasons they started', () => {
  const old = openAttempt(initialProgress, 'course', lessons[10].id);
  assert.equal(validProgress(old), true);
  assert.equal(getSeasonGate(old, 20, completed(10)), null);
  assert.equal(grantSeasonReward(old, 2, 0, completed(10)), old);
  assert.equal(getSeasonGate(old, 21, completed(10)).eligible, false);
  const legacy = [lessons[62].id];
  assert.equal(getSeasonGate(initialProgress, 63, legacy), null);
  assert.equal(getSeasonGate(initialProgress, 61, legacy), null);
  assert.equal(getSeasonGate(initialProgress, 51, legacy).eligible, false);
});

test('lesson record validation rejects invalid earned counts and season keys without rejecting legacy data', () => {
  assert.equal(validProgress(initialProgress), true);
  assert.equal(validProgress({ ...initialProgress, seasonRewards: { 2: 2, 3: 1 } }), true);
  for (const seasonRewards of [null, [], '2', 1, { 1: 2 }, { 10: 1 }, { '02': 2 }, { '3.5': 2 },
    { 2: 0 }, { 2: 3 }, { 2: '1' }, { 2: 1.5 }, { 2: null }, { 2: true }]) {
    assert.equal(validProgress({ ...initialProgress, seasonRewards }), false);
  }
});

test('partial and complete rewards survive other writes and reloads, and stay with the active learner', async () => {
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
  const earn = count => previous => grantSeasonReward(previous, 2, count, completed(10));
  const first = await restore('demo');
  first.update(earn(0));
  first.update(earn(0));
  first.update(previous => openAttempt(previous, 'practice', lessons[0].id));
  first.update(previous => act(previous, 'practice', lessons[0].id, 1, { type: 'select', choice: 'match' }));
  active = false;
  first.update(earn(1));
  active = true;
  const resumed = await restore('demo');
  assert.equal(getSeasonGate(resumed.snapshot().value, 11, completed(10)).earned, 1);
  assert.equal(getSeasonGate((await restore('other')).snapshot().value, 11, completed(10)).earned, 0);
  resumed.update(earn(1));
  assert.equal(getSeasonGate((await restore('demo')).snapshot().value, 11, completed(10)), null);
});

test('a stalled learner read is retryable and a late empty result cannot erase a saved credit', async () => {
  const stalled = Promise.withResolvers();
  const saved = grantSeasonReward(initialProgress, 2, 0, completed(10));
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

test('reward writes expose pending and failed saves across sheet reopens and retry the same credit', async () => {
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
  record.update(p => grantSeasonReward(p, 2, 0, completed(10)), { confirmSave: true });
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
