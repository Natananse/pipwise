const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/' + file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, {
    module, exports: module.exports, Promise, Error, setTimeout, clearTimeout,
    require(name) { assert.ok(name in imports, 'Unexpected import ' + name); return imports[name]; },
  });
  return module.exports;
}

const market = load('market.ts');
const contracts = load('contracts.ts');
const simulator = load('simulator.ts', { './market': market, './contracts': contracts });
const engine = load('demoMarket.ts', { './market': market, './marketTypes': load('marketTypes.ts', { './market': market }) });
const wallet = load('walletPersistence.ts', { './market': market, './contracts': contracts, './simulator': simulator });
const persistence = load('persistence.ts');
const legacyKey = 'pipswise.workspace.v1';
const priceKey = 'pipwise-moving-demo-v1';
const priceData = JSON.stringify(engine.demoMarket.serialize());
const answers = { experience: 'Know the basics', markets: ['Forex'], goal: 'Practice trading' };
const legacy = {
  language: 'am', onboardingVersion: 1, preferences: answers,
  profile: { displayName: 'Local', avatarId: 'bull', accountId: 'learner.A' },
  completed: ['forex'], bookmarks: ['fees'], predictionAnswers: { practice1: 'up' },
  wallet: simulator.openOrder(simulator.initialWallet, market.assets[0], 'buy', 100, undefined, undefined, { pricingSource: 'moving-demo-v1' }),
};
const legacyRaw = JSON.stringify(legacy);

function fixture(entries = [[legacyKey, legacyRaw], [priceKey, priceData]]) {
  const disk = new Map(entries);
  const storage = {
    async getItem(key) { return disk.get(key) ?? null; },
    async setItem(key, value) { disk.set(key, value); },
  };
  const deps = { '@react-native-async-storage/async-storage': storage, './persistence': persistence };
  const local = load('learnerStorage.ts', deps);
  const imports = {
    ...deps, react: { createContext: () => ({}) }, './learnerStorage': local,
    './simulator': simulator, './market': market, './demoMarket': engine, './demoMarketProvider': {},
    './languages': load('languages.ts'), './translations': {}, './startupTasks': {}, './walletPersistence': wallet,
  };
  const application = load('workspace.tsx', imports);
  return { ...local, ...application, disk, storage, imports, a: local.learnerScope('learner.A'), b: local.learnerScope('learner.B') };
}

test('v1 migration preserves the owner’s exact marks, trades, bookmarks and progress, with independent accounts and demo', async () => {
  const h = fixture();
  for (const scope of ['demo', h.b]) {
    const restored = await h.restoreWorkspace(scope);
    const state = JSON.parse(restored.workspace);
    assert.equal(restored.prices, null);
    assert.deepEqual(state.wallet, { cash: 10000, history: [], positions: [] });
    assert.deepEqual(state.completed, []);
    assert.deepEqual(state.bookmarks, []);
    assert.deepEqual(state.predictionAnswers, {});
    assert.equal(state.profile.displayName, '');
    assert.deepEqual(state.preferences, answers);
    assert.equal(state.language, 'am');
    assert.ok(!restored.workspace.includes('learner.A'));
  }
  const migrated = await h.restoreWorkspace(h.a);
  const state = JSON.parse(migrated.workspace);
  assert.equal(migrated.prices, priceData);
  assert.deepEqual(state.wallet, JSON.parse(legacyRaw).wallet);
  assert.deepEqual(state.bookmarks, ['fees']);
  assert.deepEqual(state.completed, ['forex']);
  assert.deepEqual(state.predictionAnswers, legacy.predictionAnswers);
  assert.equal(h.disk.get(legacyKey), legacyRaw);
  assert.equal(h.disk.get(priceKey), priceData);
  assert.deepEqual(await h.restoreWorkspace(h.a), migrated);
});

test('a verified cold restore can own untagged v1 data exactly once and an interactive sign-in cannot claim demo data', async () => {
  const older = JSON.stringify({ ...legacy, profile: undefined });
  for (const restoredAccountId of ['learner.A', undefined]) {
    const h = fixture([[legacyKey, older], [priceKey, priceData]]);
    const account = await h.restoreWorkspace(h.a, restoredAccountId);
    const demo = await h.restoreWorkspace('demo');
    const other = await h.restoreWorkspace(h.b, 'learner.B');
    assert.equal(JSON.parse(account.workspace).wallet.positions.length, restoredAccountId ? 1 : 0);
    assert.equal(JSON.parse(demo.workspace).wallet.positions.length, restoredAccountId ? 0 : 1);
    assert.equal(JSON.parse(other.workspace).wallet.positions.length, 0);
  }
});

test('failed migration writes and corrupt readbacks do not publish an incomplete copy or change v1', async () => {
  const h = fixture();
  const write = h.storage.setItem;
  const target = h.scopedKey(h.a, 'prices.v1');
  h.storage.setItem = async (key, value) => {
    if (key === target) throw new Error('disk full');
    return write(key, value);
  };
  await assert.rejects(h.restoreWorkspace(h.a), /disk full/);
  assert.equal(h.disk.get(h.scopedKey(h.a, 'state')), 'pending');
  h.storage.setItem = (key, value) => write(key, key === target ? 'truncated' : value);
  await assert.rejects(h.restoreWorkspace(h.a), /could not be verified/);
  assert.equal(h.disk.get(legacyKey), legacyRaw);
  assert.equal(h.disk.get(priceKey), priceData);
  h.storage.setItem = write;
  assert.equal((await h.restoreWorkspace(h.a)).prices, priceData);
  assert.equal(h.disk.get(h.scopedKey(h.a, 'state')), 'active');
});

test('an offline fallback cannot expose or claim an untagged former user’s original wallet', async () => {
  const older = JSON.stringify({ ...legacy, profile: undefined });
  const h = fixture([[legacyKey, older], [priceKey, priceData]]);
  const fallback = await h.restoreWorkspace('demo', null);
  assert.equal(JSON.parse(fallback.workspace).wallet.positions.length, 0);
  assert.equal(fallback.prices, null);
  const online = await h.restoreWorkspace(h.a, 'learner.A');
  assert.equal(JSON.parse(online.workspace).wallet.positions.length, 1);
  assert.equal(online.prices, priceData);
  assert.equal(h.disk.get(legacyKey), older);
});

test('missing or corrupt marks and wallets never become an empty migrated or active account', async () => {
  const h = fixture([[legacyKey, legacyRaw]]);
  await assert.rejects(h.restoreWorkspace(h.a), /prices are missing/);
  h.disk.set(priceKey, '{}');
  await assert.rejects(h.restoreWorkspace(h.a), /Invalid saved prices/);
  h.disk.set(priceKey, priceData);
  h.disk.set(legacyKey, JSON.stringify({ ...legacy, wallet: {} }));
  await assert.rejects(h.restoreWorkspace(h.a), /Invalid saved wallet/);
  h.disk.set(legacyKey, legacyRaw);
  const { workspace } = await h.restoreWorkspace(h.a);
  const key = h.scopedKey(h.a, 'workspace.v2');
  h.disk.delete(key);
  await assert.rejects(h.restoreWorkspace(h.a), /Missing saved workspace/);
  assert.equal(h.disk.has(key), false);
  h.disk.set(key, (await h.restoreWorkspace('demo')).workspace);
  await assert.rejects(h.restoreWorkspace(h.a), /Wrong or missing/);
  h.disk.set(key, workspace);
  h.disk.delete(h.scopedKey(h.a, 'prices.v1'));
  await assert.rejects(h.restoreWorkspace(h.a), /prices are missing/);
  assert.equal(h.disk.get(key), workspace);
});

test('a missing v1 wallet cannot turn into a fresh account during migration, and a repaired copy can retry', async () => {
  const damaged = JSON.stringify({ ...legacy, wallet: undefined });
  const h = fixture([[legacyKey, damaged], [priceKey, priceData]]);
  await assert.rejects(h.restoreWorkspace(h.a), /wallet/i);
  assert.equal(h.disk.get(legacyKey), damaged);
  assert.equal(h.disk.get(priceKey), priceData);
  assert.equal(h.disk.has('pipwise.legacy-owner.v2'), false);
  assert.equal(h.disk.has(h.scopedKey(h.a, 'state')), false);
  assert.equal(h.disk.has(h.scopedKey(h.a, 'workspace.v2')), false);
  h.disk.set(legacyKey, legacyRaw);
  assert.deepEqual(JSON.parse((await h.restoreWorkspace(h.a)).workspace).wallet, JSON.parse(legacyRaw).wallet);
});

test('mounted routes wait for a resolved learner, and expired callbacks cannot recreate deleted activity', async () => {
  const h = fixture([]);
  const records = load('learnerRecord.ts', { './learnerStorage': h, './startupTasks': load('startupTasks.ts') });
  const session = { ready: false, demo: false, session: null };
  const workspace = { storageScope: 'demo', loaded: false };
  const subscriptions = [];
  const react = {
    createContext: () => ({ Provider: 'provider' }),
    createElement: (_type, props) => props,
    useContext: () => provider,
    useMemo: factory => factory(),
    useLayoutEffect(effect) { subscriptions.push(effect()); },
    useSyncExternalStore(subscribe, snapshot) {
      subscriptions.push(subscribe(() => {}));
      return snapshot();
    },
  };
  react.default = react;
  const { LearnerProvider, useLearnerRecord: renderRecord } = load('learnerRecords.tsx', {
    react, './workspace': { useWorkspace: () => workspace }, './session': { useSession: () => session },
    './learnerRecord': records,
  });
  const key = 'practice.v1';
  let provider;
  const mount = async () => {
    for (const dispose of subscriptions.splice(0)) dispose();
    provider = LearnerProvider({ children: null }).value;
    const record = renderRecord(key, 0, Number.isInteger);
    await new Promise(setImmediate);
    return record;
  };
  const increment = value => value + 1;
  (await mount()).update(increment);
  await new Promise(setImmediate);
  assert.equal(h.disk.size, 0, 'a pending sign-in is not consent to write into demo');
  session.ready = true;
  workspace.loaded = true;
  (await mount()).update(increment);
  await new Promise(setImmediate);
  assert.equal(h.disk.size, 0, 'a signed-out redirect cannot start a practice attempt');
  session.session = { user: { id: 'learner.A' } };
  workspace.storageScope = h.a;
  const first = await mount();
  first.update(increment);
  assert.equal(await h.readLearnerData(h.a, key), '1');
  session.session = null;
  session.demo = true;
  workspace.storageScope = 'demo';
  const demo = await mount();
  for (const owned of await h.accountStorageKeys([...h.disk.keys()], 'learner.A')) h.disk.delete(owned);
  first.update(increment);
  await first.retry();
  demo.update(increment);
  assert.equal(await h.readLearnerData(h.a, key), null, 'a late share callback and save retry must be ignored');
  assert.equal(await h.readLearnerData('demo', key), '1');
});

test('deletion preserves a v1 workspace rewritten by a different account after rolling back the app', async () => {
  const h = fixture();
  await h.restoreWorkspace(h.a);
  const replacement = JSON.stringify({ ...legacy, profile: { ...legacy.profile, accountId: 'learner.B' } });
  h.disk.set(legacyKey, replacement);
  for (const key of await h.accountStorageKeys([...h.disk.keys()], 'learner.A')) h.disk.delete(key);
  assert.equal(h.disk.get(legacyKey), replacement);
  assert.equal(h.disk.get(priceKey), priceData);
  assert.equal(h.disk.has('pipwise.legacy-owner.v2'), false);
  assert.equal(h.disk.has(h.scopedKey(h.a, 'workspace.v2')), false);
  const restored = await h.restoreWorkspace(h.b);
  assert.deepEqual(JSON.parse(restored.workspace).wallet, JSON.parse(replacement).wallet);
});

test('a rolled-back v1 workspace belongs to its current named owner even when the v2 tag is stale', async () => {
  const h = fixture();
  const savedA = await h.restoreWorkspace(h.a);
  const replacement = { ...legacy, profile: { ...legacy.profile, accountId: 'learner.B', displayName: 'New owner' } };
  h.disk.set(legacyKey, JSON.stringify(replacement));
  const restoredB = await h.restoreWorkspace(h.b);
  assert.equal(JSON.parse(restoredB.workspace).profile.displayName, 'New owner');
  assert.deepEqual(JSON.parse(restoredB.workspace).wallet, JSON.parse(legacyRaw).wallet);
  assert.equal(h.disk.get('pipwise.legacy-owner.v2'), h.b);
  assert.deepEqual(await h.restoreWorkspace(h.a), savedA);
});

test('deleting the new owner before migration removes their original and stale tag while preserving the other wallet', async () => {
  const h = fixture();
  const savedA = await h.restoreWorkspace(h.a);
  h.disk.set(legacyKey, JSON.stringify({ ...legacy, profile: { ...legacy.profile, accountId: 'learner.B' } }));
  for (const key of await h.accountStorageKeys([...h.disk.keys()], 'learner.B')) h.disk.delete(key);
  assert.equal(h.disk.has(legacyKey), false);
  assert.equal(h.disk.has(priceKey), false);
  assert.equal(h.disk.has('pipwise.legacy-owner.v2'), false);
  assert.deepEqual(await h.restoreWorkspace(h.a), savedA);
  assert.equal((await h.restoreWorkspace('demo')).prices, null);
});

test('scope keys are collision-free and private learning data survives switching until only its owner deletes it', async () => {
  const h = fixture();
  const ids = ['demo', 'learner.A', 'learner.A.1', 'learner.A%2E1', 'ዝ', '🎯'];
  assert.equal(new Set(['demo', ...ids.map(h.learnerScope)]).size, ids.length + 1);
  assert.throws(() => h.scopedKey('demo.extra', 'learning.v1'));
  await h.restoreWorkspace(h.a);
  for (const scope of [h.a, 'demo', h.b]) {
    assert.equal(await h.readLearnerData(scope, 'learning.v1'), null);
    await h.saveLearnerData(scope, 'learning.v1', 'note for ' + scope);
  }
  const remove = await h.accountStorageKeys([...h.disk.keys()], 'learner.A');
  for (const key of remove) h.disk.delete(key);
  assert.equal(h.disk.has(legacyKey), false);
  assert.equal(h.disk.has(priceKey), false);
  assert.equal(await h.readLearnerData(h.a, 'learning.v1'), null);
  assert.equal(await h.readLearnerData('demo', 'learning.v1'), 'note for demo');
  assert.equal(await h.readLearnerData(h.b, 'learning.v1'), 'note for ' + h.b);
  await persistence.pausePersistenceForAccountDeletion();
  try { await assert.rejects(h.saveLearnerData(h.a, 'learning.v1', 'late'), /cleanup/); }
  finally { persistence.resumePersistenceAfterAccountDeletion(); }
  assert.equal(await h.readLearnerData(h.a, 'learning.v1'), null);
});

test('a save submitted during deletion stays cancelled if providers resume before its queued callback', async () => {
  const h = fixture([]);
  await persistence.pausePersistenceForAccountDeletion();
  const late = h.saveLearnerData(h.a, 'lessons.v1', 'old attempt');
  persistence.resumePersistenceAfterAccountDeletion();
  await assert.rejects(late, /cleanup/);
  assert.equal(await h.readLearnerData(h.a, 'lessons.v1'), null);
  await h.saveLearnerData(h.b, 'lessons.v1', 'new attempt');
  assert.equal(await h.readLearnerData(h.b, 'lessons.v1'), 'new attempt');
});

test('practice set persists as an integer within the 56 available chart cases', () => {
  const h = fixture([]);
  for (const practiceSet of [0, 55]) assert.equal(h.parseWorkspaceData(JSON.stringify({ practiceSet })).practiceSet, practiceSet);
  for (const practiceSet of [-1, 56, 1.2, null, '4']) assert.throws(() => h.parseWorkspaceData(JSON.stringify({ practiceSet })));
});

test('a trade saving during an account switch finishes only in the original wallet and a late edit cannot leak', async () => {
  const h = fixture([]);
  const restored = await h.restoreWorkspace(h.a);
  const slots = [];
  let cursor = 0;
  const react = {
    createContext: () => ({ Provider: 'provider' }),
    createElement: (_type, props) => props,
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = value; }];
    },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useCallback(callback) { return callback; },
    useEffect(effect) { const index = cursor++; if (!(index in slots)) slots[index] = effect(); },
  };
  react.default = react;
  const { WorkspaceProvider } = load('workspace.tsx', {
    ...h.imports, react, './startupTasks': load('startupTasks.ts'),
    './demoMarketProvider': {
      useDemoMarketStatus: () => ({ ready: true }),
      persistDemoMarket: scope => h.storage.setItem(h.scopedKey(scope, 'prices.v1'), priceData),
    },
  });
  function render() { cursor = 0; return WorkspaceProvider({ storageScope: h.a, restored, children: null }).value; }
  render();
  await new Promise(resolve => setImmediate(resolve));
  const account = render();
  assert.equal(account.storageScope, h.a);
  assert.equal(account.loaded, true);
  const gate = Promise.withResolvers();
  const write = h.storage.setItem;
  h.storage.setItem = async (key, data) => {
    if (key === h.scopedKey(h.a, 'workspace.v2')) await gate.promise;
    return write(key, data);
  };
  const trade = account.trade(market.assets[0], 'buy', 1000, undefined, undefined, undefined,
    { lots: 0.01, leverage: 1, automaticExits: false });
  await new Promise(resolve => setImmediate(resolve));
  for (const slot of slots) if (typeof slot === 'function') slot();
  account.update({ bookmarks: ['private draft'] });
  let switched = false;
  const next = h.restoreWorkspace(h.b).then(result => { switched = true; return result; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(switched, false);
  gate.resolve();
  const [position, other] = await Promise.all([trade, next]);
  const original = await h.restoreWorkspace(h.a);
  assert.equal(JSON.parse(original.workspace).wallet.positions[0].id, position.id);
  assert.equal(original.prices, priceData);
  assert.deepEqual(JSON.parse(original.workspace).bookmarks, []);
  assert.equal(JSON.parse(other.workspace).wallet.positions.length, 0);
  assert.equal(other.prices, null);
  assert.deepEqual(JSON.parse(other.workspace).bookmarks, []);
});

test('a completed setup before verification fills missing v1 answers without replacing the returning wallet or copying demo notes', async () => {
  const original = { ...legacy, language: undefined, onboardingVersion: undefined, preferences: undefined };
  const h = fixture([[legacyKey, JSON.stringify(original)], [priceKey, priceData]]);
  const demo = JSON.parse((await h.restoreWorkspace('demo')).workspace);
  const completed = { ...demo, preferences: answers, language: 'am', onboardingVersion: 1,
    completed: ['private-quiz'], wallet: { ...demo.wallet, cash: 555, history: [{
      id: 'private', symbol: 'EUR/USD', direction: 'sell', entry: 1.085, quantity: 1, fee: .000217,
      opened: '2026-10-01T12:00:00Z', closed: '2026-10-01T13:00:00Z', pnl: 1,
      journal: { answer: 'changed', reviewedAt: '2026-10-01T13:00:00Z', note: 'personal note', emotion: 'Calm' },
    }] } };
  h.disk.set(h.scopedKey('demo', 'workspace.v2'), JSON.stringify(completed));
  for (const scope of [h.a, h.b]) {
    const saved = await h.restoreWorkspace(scope);
    const data = JSON.parse(saved.workspace);
    assert.equal(data.language, 'am');
    assert.deepEqual(data.preferences, answers);
    assert.equal(data.onboardingVersion, 1);
    assert.doesNotMatch(saved.workspace, /personal note|private-quiz/);
    assert.deepEqual(data.wallet, scope === h.a ? JSON.parse(legacyRaw).wallet : { cash: 10000, history: [], positions: [] });
    assert.equal(saved.prices, scope === h.a ? priceData : null);
    assert.deepEqual(await h.restoreWorkspace(scope), saved);
  }
  assert.deepEqual(JSON.parse((await h.restoreWorkspace('demo')).workspace), completed);
});
