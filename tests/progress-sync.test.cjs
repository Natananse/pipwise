const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const { createHash, randomUUID } = require('node:crypto');

const app = local();
const { snapshotOf, validSnapshot, reconcileProgress, mergeProgress, walletText } = app('src/lib/progressSync');
const { initialWallet, openOrder, closePosition } = app('src/lib/simulator');
const { assets } = app('src/lib/market');
const { createDemoMarket } = app('src/lib/demoMarket');
const { act, completeLesson, initialProgress, openAttempt } = app('src/lib/lessonAttempts');
const { lessons } = app('src/lib/lessons');
const { advance, emptyPractice, beginDaily } = app('src/lib/practiceLog');
const { learnerScope, scopedKey } = local({ '@react-native-async-storage/async-storage': {} })('src/lib/learnerStorage');
const fresh = () => snapshotOf({ wallet: initialWallet, completed: [], favorites: [], bookmarks: [] });
const owner = '12345678-1234-4234-8234-123456789012';
const stamp = () => ({ revision: randomUUID(), updatedAt: new Date().toISOString() });
const digest = text => createHash('sha256').update(text).digest('hex');
const fingerprint = data => digest(walletText(data.wallet));
const one = { ...fresh(), completed: [lessons[0].id], favorites: ['XAU/USD'], bookmarks: ['one'],
  lessons: { ...initialProgress, days: ['2026-04-02'], seasonRewards: { 2: 1 } },
  practice: beginDaily(emptyPractice, new Date('2026-04-02T10:20:00Z')) };
const two = { ...fresh(), completed: [lessons[1].id], favorites: ['EUR/USD'], bookmarks: ['two'],
  lessons: { ...initialProgress, days: ['2026-04-03'], seasonRewards: { 2: 1, 3: 2 } } };
const moving = { ...one, wallet: openOrder(initialWallet, assets[0], 'buy', 10, undefined, undefined, { pricingSource: 'moving-demo-v1' }),
  prices: createDemoMarket().stringify() };
const closed = { ...two, wallet: closePosition(moving.wallet, moving.wallet.positions[0].id, assets[0].price) };

test('backup selects only practice data and verifies the wallet, price clock and activities', () => {
  const data = snapshotOf({ ...one, profile: { accountId: owner }, credentials: 'excluded', replay: 'excluded' });
  const { active, attempts } = one.practice;
  assert.doesNotMatch(JSON.stringify(data), /excluded|accountId/);
  assert.ok(validSnapshot(moving));
  for (const bad of [
    { ...one, owner }, { ...moving, prices: null }, { ...moving, prices: '{}' }, { ...fresh(), prices: moving.prices },
    { ...one, lessons: { ...one.lessons, seasonRewards: {2:3} } }, { ...one, wallet: { ...initialWallet, cash: '100' } },
    { ...one, practice: { version: 1, active: 'unknown', attempts: {} } }, { ...one, practice: { ...one.practice, token: 'no' } },
    { ...one, practice: { ...one.practice, active: [active] } },
    { ...one, practice: { ...one.practice, attempts: { [active]: { ...attempts[active], day: [attempts[active].day] } } } },
    { ...moving, wallet: { ...moving.wallet, positions: [...moving.wallet.positions, ...moving.wallet.positions] } },
  ]) assert.equal(validSnapshot(bad), false);
});

test('lesson merges keep filled drafts and later successful attempts regardless of device order', () => {
  const id = 'why-people-trade';
  const open = openAttempt(initialProgress, 'practice', id);
  const apply = (progress, action) => act(progress, 'practice', id, progress.practice[id].round, action);
  const answer = progress => apply(progress, { type: 'select', choice: 'match' });
  const check = progress => apply(progress, { type: 'check', review: true });
  const draft = answer(open);
  const passed = check(draft);
  const latest = check(answer(apply(passed, { type: 'retry' })));
  for (const [before, after] of [[open, draft], [draft, passed], [passed, latest]]) {
    const a = { ...fresh(), lessons: before }, b = { ...fresh(), lessons: after };
    assert.equal(mergeProgress(a, b).lessons.practice[id], after.practice[id]);
    assert.equal(mergeProgress(b, a).lessons.practice[id], after.practice[id]);
  }
});

test('an older pass cannot overwrite a new practice or course review attempt', () => {
  const id = lessons[0].id;
  for (const mode of ['practice', 'course']) {
    const apply = (progress, action) => act(progress, mode, id, progress[mode][id].round, action);
    const open = openAttempt(initialProgress, mode, id);
    const passed = apply(apply(open, { type: 'select', choice: 'match' }), { type: 'check', review: mode === 'practice' });
    const completed = completeLesson(passed, [], id);
    const previous = { ...fresh(), completed, lessons: passed };
    const retry = apply(passed, { type: 'retry' });
    const draft = apply(retry, { type: 'select', choice: 'swapped' });
    const missed = apply(draft, { type: 'check', review: true });
    for (const current of [retry, draft, missed]) {
      const latest = { ...previous, lessons: current };
      for (const merged of [mergeProgress(previous, latest), mergeProgress(latest, previous)]) {
        assert.equal(merged.lessons[mode][id], current[mode][id]);
        assert.deepEqual([...merged.completed], mode === 'course' ? [id] : []);
        assert.equal(merged.lessons.first[id], mode === 'course' ? true : undefined);
      }
    }
  }
});

test('conflicting private reflections stop sync before upload or local writes', async () => {
  const id = 'hypothesis';
  const open = openAttempt(initialProgress, 'course', id);
  const draft = text => act(open, 'course', id, 1, { type: 'input', field: 0, text });
  const local = { ...fresh(), lessons: draft('My original note') };
  const saved = { ...fresh(), lessons: act(draft('My other note'), 'course', id, 1, { type: 'check', review: false }) };
  assert.equal(mergeProgress({ ...fresh(), lessons: open }, local).lessons.course[id].answers[0], 'My original note');
  assert.throws(() => mergeProgress(saved, local), /REFLECTION_CONFLICT/);
  const h = storage();
  h.map.set(h.key('lessons.v1'), JSON.stringify(local.lessons));
  const before = [...h.map];
  await assert.rejects(h.syncProgress(owner, { ...stamp(), data: saved }, false, () => true), /REFLECTION_CONFLICT/);
  assert.deepEqual([...h.map], before);
  assert.equal(h.writes.length, 0);
});

test('puzzle merges retain the earliest answer, finished retry and events from both devices', () => {
  const key = one.practice.active;
  const [firstChoice, secondChoice] = one.practice.attempts[key].order;
  const answer = (choice, at) => advance(one.practice, key, 'answer', choice, new Date(at));
  const earlier = advance(answer(firstChoice, '2026-04-02T10:21:00Z'), key, 'shared');
  const later = advance(answer(secondChoice, '2026-04-02T10:22:00Z'), key, 'explain');
  const retrying = advance(later, key, 'retry');
  const finished = advance(retrying, key, 'answer', secondChoice);
  const merge = (a, b) => mergeProgress({ ...one, practice: a }, { ...one, practice: b }).practice;
  for (const log of [merge(retrying, finished), merge(finished, retrying), merge(earlier, finished), merge(finished, earlier)]) {
    const result = log.attempts[key];
    assert.equal(result.step, 'explanation');
    assert.equal(result.tries, 2);
    assert.equal(result.choice, secondChoice);
    assert.equal(result.explained, true);
  }
  for (const log of [merge(earlier, later), merge(later, earlier), merge(earlier, finished), merge(finished, earlier)]) {
    const result = log.attempts[key];
    assert.equal(result.first, firstChoice);
    assert.equal(result.answered, earlier.attempts[key].answered);
    assert.equal(result.openedShare, true);
    assert.equal(result.explained, true);
  }
});

test('two phones combine activity without duplicating days, completion, rewards or trades', () => {
  const saved = mergeProgress(two, moving);
  assert.equal(saved.wallet.positions.length, 1);
  assert.equal(saved.prices, moving.prices);
  assert.deepEqual([...saved.lessons.days], ['2026-04-02','2026-04-03']);
  assert.equal(saved.lessons.seasonRewards[2], 1);
  assert.equal(saved.lessons.seasonRewards[3], 2);
  assert.equal(saved.completed.length, 2);
  assert.equal(Object.keys(saved.practice.attempts).length, 1);
  assert.equal(mergeProgress(saved, moving).completed.length, 2);
  assert.throws(() => mergeProgress(closed, moving), /WALLET_CONFLICT/);
});

test('single-writer changes propagate in either direction and conflicts fail closed', () => {
  const remote = { ...stamp(), data: closed };
  const cursor = { ...stamp(), walletHash: fingerprint(moving) };
  assert.equal(reconcileProgress(moving, remote, cursor, fingerprint(moving), fingerprint(closed)).wallet, closed.wallet);
  assert.equal(reconcileProgress(closed, { ...stamp(), data: moving }, cursor, fingerprint(closed), fingerprint(moving)).wallet, closed.wallet);
  assert.equal(reconcileProgress(closed, { ...cursor, data: moving }, cursor, fingerprint(closed)), closed);
  const other = { ...fresh(), wallet: openOrder(initialWallet, assets[2], 'sell', 0.1) };
  assert.throws(() => reconcileProgress(other, remote, cursor, fingerprint(other), fingerprint(closed)), /WALLET_CONFLICT/);
  assert.equal(walletText(threeKeys()), walletText({ cash: 10000, history: [], positions: [] }));
  function threeKeys() { return { history: [], positions: [], cash: 10000 }; }
});

function storage(account = owner) {
  const scope = learnerScope(account || undefined);
  const key = name => scopedKey(scope, name);
  const map = new Map([[key('state'), 'active'], [key('workspace.v2'), JSON.stringify({ ...fresh(), ownerScope: scope, language: 'am', profile: { avatarId: 'owl', displayName: 'Local' } })]]);
  const writes = [];
  let fail, listener;
  const load = local({
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async k => map.get(k) ?? null,
      setItem: async (k, data) => { if (k === fail) throw Error('disk full'); map.set(k, data); },
      removeItem: async k => map.delete(k),
    } },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (_, text) => digest(text) },
    './workspace': { parseWorkspaceData: raw => JSON.parse(raw) },
    './backupTransport': {
      writeBackup: async (...args) => { writes.push(args); return stamp(); },
      removeBackup: async (...args) => writes.push(args),
    },
    './neonAuth': { subscribeAuth: cb => { listener = cb; return () => {}; } },
  });
  return { ...load('src/lib/backupStorage'), scope, key, map, writes, fail: k => { fail = k; }, signOut: () => listener(null) };
}

test('interrupted restore resumes all records and preserves device identity and preferences', async () => {
  const h = storage();
  const backup = { ...stamp(), data: moving };
  h.fail(h.key('practice.v1'));
  await assert.rejects(h.syncProgress(owner, backup, false, () => true), /disk full/);
  assert.ok(h.map.has(h.key('sync-pending.v1')));
  h.fail();
  await h.resumeProgressSync(h.scope);
  const work = JSON.parse(h.map.get(h.key('workspace.v2')));
  assert.equal(work.language, 'am');
  assert.equal(work.profile.displayName, 'Local');
  assert.equal(work.wallet.positions.length, 1);
  assert.equal(work.ownerScope, h.scope);
  assert.equal(h.map.get(h.key('prices.v1')), moving.prices);
  assert.equal(h.map.has(h.key('sync-pending.v1')), false);
  assert.equal(h.writes.length, 1);
  assert.deepEqual(h.writes[0].slice(0, 2), [owner, backup.revision]);
  assert.equal(JSON.parse(h.map.get(h.key('sync-cursor.v1'))).walletHash, fingerprint(moving));
  await h.resumeProgressSync(h.scope);
  assert.equal(h.writes.length, 1);
});

test('sync refuses changed identity, corrupt work and an unmounted workspace', async () => {
  const h = storage();
  const run = h.syncProgress(owner, null, false, () => true);
  h.signOut();
  await assert.rejects(run, /REAUTH/);
  await assert.rejects(h.syncProgress(owner, null, false, () => false), /REAUTH/);
  h.map.set(h.key('workspace.v2'), JSON.stringify({ ...fresh(), ownerScope: 'demo' }));
  await assert.rejects(h.syncProgress(owner, null, false, () => true), /INVALID_PROGRESS/);
  assert.equal(h.writes.length, 0);
});

test('demo recovery is entirely local and cannot replace signed-in data', async () => {
  const h = storage(null);
  const otherKey = scopedKey(learnerScope(owner), 'workspace.v2');
  h.map.set(otherKey, 'untouched');
  await h.restoreDemo(moving, () => true);
  assert.equal(h.map.get(otherKey), 'untouched');
  assert.equal(h.writes.length, 0);
  assert.equal(h.map.has(h.key('sync-cursor.v1')), false);
  assert.equal(JSON.parse(h.map.get(h.key('workspace.v2'))).wallet.positions.length, 1);
  await assert.rejects(h.restoreDemo(closed, () => true), /WALLET_CONFLICT/);
});

test('deleting a remote copy does not erase the local wallet', async () => {
  const h = storage();
  const backup = { ...stamp(), data: moving };
  await h.syncProgress(owner, backup, true, () => true);
  assert.deepEqual(h.writes, [[owner, backup.revision]]);
  assert.ok(h.map.get(h.key('workspace.v2')));
});

test('a recreated cloud copy can add lessons without erasing trades on a previously synced phone', async () => {
  const h = storage();
  await h.syncProgress(owner, { ...stamp(), data: closed }, false, () => true);
  const replacement = { ...stamp(), data: one };
  await h.syncProgress(owner, replacement, false, () => true);
  const saved = JSON.parse(h.map.get(h.key('workspace.v2')));
  assert.equal(walletText(saved.wallet), walletText(closed.wallet));
  assert.equal(saved.completed.length, 2);
  assert.equal(h.writes[1][1], replacement.revision);
  assert.equal(walletText(h.writes[1][2].wallet), walletText(closed.wallet));
});

test('a stale cursor cannot replace unrelated trades, reopen a close or change a fill', async () => {
  const h = storage();
  await h.syncProgress(owner, { ...stamp(), data: closed }, false, () => true);
  const before = [...h.map];
  const independent = { ...one, wallet: openOrder(initialWallet, assets[1], 'sell', 1) };
  const changed = { ...closed, wallet: { ...closed.wallet, history: [{ ...closed.wallet.history[0], exit: 1.5 }] } };
  for (const data of [independent, moving, changed]) {
    await assert.rejects(h.syncProgress(owner, { ...stamp(), data }, false, () => true), /WALLET_CONFLICT/);
    assert.deepEqual([...h.map], before);
    assert.equal(h.writes.length, 1);
  }
});

test('a synced phone can edit or remove a journal entry but cannot drop a trade from the cloud', () => {
  const remote = { ...stamp(), data: closed };
  const cursor = { revision: remote.revision, updatedAt: remote.updatedAt, walletHash: fingerprint(closed) };
  const journal = { reviewedAt: '2026-12-29T08:36:00Z', answer: 'yes', note: 'Practice only' };
  const edited = { ...closed, wallet: { ...closed.wallet, history: [{ ...closed.wallet.history[0], journal }] } };
  assert.equal(reconcileProgress(edited, remote, cursor, fingerprint(edited)), edited);
  assert.equal(reconcileProgress(closed, { ...stamp(), data: edited }, cursor, fingerprint(closed), fingerprint(edited)).wallet, edited.wallet);
  assert.equal(reconcileProgress(closed, { ...remote, data: edited }, { ...cursor, walletHash: fingerprint(edited) }, fingerprint(closed)), closed);
  assert.throws(() => reconcileProgress(one, remote, cursor, fingerprint(one)), /WALLET_CONFLICT/);
  assert.throws(() => reconcileProgress(moving, { ...stamp(), data: closed }, cursor, fingerprint(moving), fingerprint(closed)), /WALLET_CONFLICT/);
});

test('switching market streams stops before changing an active challenge or uploading any data', async () => {
  const h = storage();
  h.map.set(h.key('challenge.v1'), JSON.stringify({ current: { status: 'active' } }));
  await assert.rejects(h.syncProgress(owner, { ...stamp(), data: moving }, false, () => true), /ACTIVE_CHALLENGE/);
  assert.equal(h.writes.length, 0);
  assert.equal(h.map.has(h.key('sync-pending.v1')), false);
});

test('two phones with the same open position preserve the latest compatible prices', () => {
  const market = createDemoMarket();
  const earlier = { ...moving, prices: market.stringify() };
  market.tick();
  const later = { ...moving, prices: market.stringify() };
  assert.equal(mergeProgress(earlier, later).prices, later.prices);
  assert.equal(mergeProgress(later, earlier).prices, later.prices);
  const different = createDemoMarket({ now: () => Date.now() + 1000 });
  assert.throws(() => mergeProgress(earlier, { ...moving, prices: different.stringify() }), /WALLET_CONFLICT/);
});

test('a new order on one phone never rewinds newer quotes seen on the other phone', () => {
  const market = createDemoMarket();
  const changed = { ...moving, prices: market.stringify(),
    wallet: openOrder(moving.wallet, assets[1], 'buy', 0.01, undefined, undefined, { pricingSource: 'moving-demo-v1' }) };
  market.tick();
  const observed = { ...moving, prices: market.stringify() };
  const cursor = { ...stamp(), walletHash: fingerprint(moving) };
  const sync = (a, b) => reconcileProgress(a, { ...stamp(), data: b }, cursor, fingerprint(a), fingerprint(b));
  for (const result of [sync(observed, changed), sync(changed, observed)]) {
    assert.equal(result.wallet, changed.wallet);
    assert.equal(result.prices, observed.prices);
  }
  const otherClock = createDemoMarket({ now: () => Date.now() + 1000 });
  assert.throws(() => sync(observed, { ...changed, prices: otherClock.stringify() }), /WALLET_CONFLICT/);
});

test('the size cap applies to merged local restores before the first write', async () => {
  const h = storage(null);
  const names = n => Array.from({ length: 4000 }, (_, i) => String(n + i).padEnd(200, 'a'));
  h.map.set(h.key('workspace.v2'), JSON.stringify({ ...fresh(), ownerScope: 'demo', profile: {}, bookmarks: names(0) }));
  await assert.rejects(h.restoreDemo({ ...two, bookmarks: names(4000) }, () => true), /TOO_LARGE/);
  assert.equal(h.map.has(h.key('sync-pending.v1')), false);
});
