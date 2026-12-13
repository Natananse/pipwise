const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function secureStorageErrors() {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/secureStorage.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, {
    module, exports: module.exports,
    require(name) {
      assert.equal(name, 'expo');
      return { requireOptionalNativeModule: () => null };
    },
  });
  return module.exports;
}
const { SecureStorageUnavailableError } = secureStorageErrors();

function harness({ platform = 'android', onWrite = async () => {}, authRead = async () => null, saved = { demo: '1', disclaimer: '1', onboarded: '1' }, env = {}, cleanup = async () => {}, wait = task => task } = {}) {
  const slots = [];
  const storageWrites = [];
  const listeners = new Set();
  const cleanupCalls = [];
  let cursor = 0;
  let pendingEffects = [];
  let tree;
  let appState;
  let read = authRead;
  const same = (a, b) => a && b && a.length === b.length && a.every((value, index) => value === b[index]);
  const react = {
    createContext: () => ({ Provider: 'SessionProvider' }),
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useContext: context => context,
    useState(initial) {
      const index = cursor++;
      const slot = slots[index] ||= { value: typeof initial === 'function' ? initial() : initial };
      return [slot.value, next => { slot.value = typeof next === 'function' ? next(slot.value) : next; }];
    },
    useRef(initial) {
      const index = cursor++;
      return slots[index] ||= { current: initial };
    },
    useCallback(callback, dependencies) {
      const index = cursor++;
      if (!same(slots[index]?.dependencies, dependencies)) slots[index] = { callback, dependencies };
      return slots[index].callback;
    },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = slots[index];
      if (!same(previous?.dependencies, dependencies)) {
        const slot = slots[index] = { dependencies, cleanup: previous?.cleanup };
        pendingEffects.push(() => { slot.cleanup?.(); slot.cleanup = effect(); });
      }
    },
  };
  react.default = react;
  class StartupTimeoutError extends Error {}
  const imports = {
    react,
    '@react-native-async-storage/async-storage': {
      multiGet: async keys => keys.map(key => [key, saved[key] ?? null]),
      setItem: async (...args) => { storageWrites.push(['set', ...args]); await onWrite(...args); },
      removeItem: async (...args) => { storageWrites.push(['remove', ...args]); },
    },
    'react-native': { Platform: { OS: platform }, AppState: { addEventListener: (_, callback) => { appState = callback; return { remove() {} }; } } },
    './neonAuth': {
      authConfigured: true, getAuthSession: () => read(), signOut: async () => {},
      publishAccountDeletion: () => { listeners.forEach(listener => listener(null)); },
      subscribeAuth: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    },
    './startupTasks': { StartupTimeoutError, withStartupTimeout: wait },
    './secureStorage': { SecureStorageUnavailableError },
    './accountDetails': { syncPendingRegistrationDetails: async () => {} },
    './accountDeletion': { clearDeletedAccountLocalData: async accountId => { cleanupCalls.push(accountId); await cleanup(); } },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/session.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, {
    module, exports: module.exports, Promise, Object, __DEV__: false, process: { env },
    require(name) { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; },
  });
  const render = () => {
    cursor = 0;
    pendingEffects = [];
    tree = module.exports.SessionProvider({ children: null });
    pendingEffects.forEach(effect => effect());
  };
  render();
  return {
    storageWrites, cleanupCalls,
    value: () => tree.props.value,
    setAuthRead: next => { read = next; },
    foreground: () => appState('active'),
    emitSession: session => { listeners.forEach(listener => listener(session)); },
    retry: () => { tree.props.value.retryInitialization(); render(); },
    async flush() { await new Promise(resolve => setImmediate(resolve)); render(); },
    unmount: () => { slots.forEach(slot => slot.cleanup?.()); },
  };
}

test('offline practice is a local, free fallback that preserves credentials and never restores an account on foreground', async () => {
  const h = harness({ saved: { onboarded: '1' }, authRead: async () => { throw new Error('Offline'); } });
  await h.flush();
  assert.equal(h.value().canContinueOffline, true);
  h.value().continueOffline();
  await h.flush();
  assert.equal(h.value().initializationError, '');
  assert.equal(h.value().demo, true);
  const signedIn = { user: { id: 'verified-user' } };
  h.setAuthRead(async () => signedIn);
  h.foreground();
  await h.flush();
  assert.equal(h.value().session, null);
  assert.deepEqual(h.storageWrites, []);
  h.emitSession(signedIn);
  await h.flush();
  assert.equal(h.value().demo, false);
  assert.equal(h.value().session, signedIn);
  h.unmount();
});

test('a local setup failure cannot be bypassed via the offline practice fallback', async () => {
  const h = harness({ saved: null, authRead: async () => { throw new Error('Offline'); } });
  await h.flush();
  assert.equal(h.value().canContinueOffline, false);
  h.value().continueOffline();
  await h.flush();
  assert.equal(h.value().demo, false);
  assert.match(h.value().initializationError, /saved setup/);
  h.unmount();
});

test('recovery input survives an initial cold restore once, is cleared on sign-out, and never goes to storage', async () => {
  const restore = Promise.withResolvers();
  const h = harness({ saved: {}, authRead: () => restore.promise });
  const input = { token: 'one-use-token' };
  h.value().beginPasswordRecovery(input);
  restore.resolve({ user: { id: 'member' } });
  await h.flush();
  assert.equal(h.value().passwordRecovery, true);
  assert.equal(h.value().takePasswordRecovery(), input);
  assert.equal(h.value().takePasswordRecovery(), null);
  h.value().clearPasswordRecovery();
  const emailInput = { email: 'someone@example.test' };
  h.value().beginPasswordRecovery(emailInput);
  await h.flush();
  assert.equal(h.value().passwordRecovery, false);
  assert.equal(h.value().takePasswordRecovery(), emailInput);
  h.value().beginPasswordRecovery(input);
  h.emitSession(null);
  await h.flush();
  assert.equal(h.value().passwordRecovery, false);
  assert.equal(h.value().takePasswordRecovery(), null);
  assert.deepEqual(h.storageWrites, []);
  h.unmount();
});

test('a restored account takes priority over a stale saved demo flag', async () => {
  const h = harness({ authRead: async () => ({ user: { id: 'returning-user' } }) });
  await h.flush();
  assert.equal(h.value().session.user.id, 'returning-user');
  assert.equal(h.value().demo, false);
  assert.equal(h.value().canContinueOffline, false);
  h.unmount();
});

test('a saved demo can restart offline without opening private account routes or waiting for a manual retry', async () => {
  const h = harness({ authRead: async () => { throw new Error('Network request failed'); } });
  await h.flush();
  assert.equal(h.value().ready, true);
  assert.equal(h.value().initializationError, '');
  assert.equal(h.value().demo, true);
  assert.equal(h.value().session, null);
  assert.equal(h.value().restoredAccountId, undefined);
  h.unmount();
});

test('missing native secure storage reaches the startup UI with reinstall guidance while saved setup remains intact', async () => {
  const missing = new SecureStorageUnavailableError();
  const h = harness({ authRead: async () => { throw missing; } });
  await h.flush();
  const value = h.value();
  assert.equal(value.ready, true);
  assert.equal(value.initializationError, missing.message);
  assert.match(value.initializationError, /Rebuild and install/);
  assert.equal(value.demo, true);
  assert.equal(value.onboarded, true);
  assert.equal(value.disclaimerAccepted, true);
  assert.equal(value.session, null);
  assert.deepEqual(h.storageWrites, [], 'failed native reads must not clear or migrate saved data');
  h.unmount();
});

test('cleanup timeout retries await the same physical operation and reset providers only once', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let cleanupWaits = 0;
  const h = harness({
    authRead: async () => ({ user: { id: 'account-a' } }), cleanup: () => gate,
    wait: (task, message) => message?.startsWith('Your account was deleted') && cleanupWaits++ === 0
      ? Promise.reject(new Error('Mock UI timeout')) : task,
  });
  await h.flush();
  await assert.rejects(h.value().finishAccountDeletion('account-a'), /Mock UI timeout/);
  await new Promise(resolve => setImmediate(resolve));
  const retry = h.value().finishAccountDeletion('account-a');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.cleanupCalls, ['account-a']);
  assert.equal(h.value().accountDataVersion, 0);
  release();
  await retry;
  await h.flush();
  assert.equal(h.value().accountDataVersion, 1);
  assert.equal(h.value().session, null);
  await h.value().finishAccountDeletion('account-a');
  await h.flush();
  assert.deepEqual(h.cleanupCalls, ['account-a']);
  assert.equal(h.value().accountDataVersion, 1);
  h.unmount();
});

test('a partial account erase keeps the retry screen across stale and new foreground refreshes', async () => {
  const delayed = Promise.withResolvers();
  let fail = true;
  const h = harness({
    authRead: async () => ({ user: { id: 'account-a' } }),
    cleanup: async () => { if (fail) throw new Error('Storage unavailable'); },
  });
  await h.flush();
  h.setAuthRead(() => delayed.promise);
  h.foreground();
  await assert.rejects(h.value().finishAccountDeletion('account-a'), /Storage unavailable/);
  delayed.resolve(null);
  await h.flush();
  assert.equal(h.value().session?.user.id, 'account-a');
  let reads = 0;
  h.setAuthRead(async () => { reads++; return null; });
  h.foreground();
  await h.flush();
  assert.equal(reads, 0);
  assert.equal(h.value().session?.user.id, 'account-a');
  assert.equal(h.value().accountDataVersion, 0);
  fail = false;
  await h.value().finishAccountDeletion('account-a');
  await h.flush();
  assert.deepEqual(h.cleanupCalls, ['account-a', 'account-a']);
  assert.equal(h.value().session, null);
  assert.equal(h.value().accountDataVersion, 1);
  h.foreground();
  await h.flush();
  assert.equal(reads, 1);
  h.unmount();
});

test('identity change before physical cleanup preserves the newly signed-in account and local records', async () => {
  const h = harness({ authRead: async () => ({ user: { id: 'account-a' } }) });
  await h.flush();
  const pending = h.value().finishAccountDeletion('account-a');
  h.emitSession({ user: { id: 'account-b' } });
  await assert.rejects(pending, error => error.code === 'DELETED_ACCOUNT_CHANGED');
  await h.flush();
  assert.deepEqual(h.cleanupCalls, []);
  assert.equal(h.value().session.user.id, 'account-b');
  assert.equal(h.value().accountDataVersion, 0);
  assert.deepEqual(h.storageWrites, []);
  h.unmount();
});

test('when auth detects a different account before cleanup, foreground can restore that account', async () => {
  const h = harness({
    authRead: async () => ({ user: { id: 'account-a' } }),
    cleanup: async () => { throw Object.assign(new Error('Account changed'), { code: 'DELETED_ACCOUNT_CHANGED' }); },
  });
  await h.flush();
  await assert.rejects(h.value().finishAccountDeletion('account-a'), { code: 'DELETED_ACCOUNT_CHANGED' });
  h.setAuthRead(async () => ({ user: { id: 'account-b' } }));
  h.foreground();
  await h.flush();
  assert.equal(h.value().session?.user.id, 'account-b');
  assert.equal(h.value().accountDataVersion, 0);
  h.unmount();
});

test('unknown authentication errors stay sanitized in the startup UI', async () => {
  const h = harness({ authRead: async () => { throw new Error('Private diagnostic token=secret'); } });
  await h.flush();
  assert.equal(h.value().initializationError, 'Could not restore your sign-in session.');
  assert.ok(!h.value().initializationError.includes('secret'));
  assert.deepEqual(h.storageWrites, []);
  h.unmount();
});

test('retry restores the real session after native storage becomes available without resetting setup', async () => {
  const h = harness({ authRead: async () => { throw new SecureStorageUnavailableError(); } });
  await h.flush();
  const session = { user: { id: 'existing-user', email: 'tester@example.test' } };
  h.setAuthRead(async () => session);
  h.retry();
  await h.flush();
  assert.equal(h.value().initializationError, '');
  assert.equal(h.value().session, session);
  assert.equal(h.value().onboarded, true);
  assert.deepEqual(h.storageWrites, []);
  h.unmount();
});

test('an older failed startup cannot replace a newer authenticated session event', async () => {
  let rejectRead;
  const pending = new Promise((_resolve, reject) => { rejectRead = reject; });
  const h = harness({ authRead: () => pending });
  const session = { user: { id: 'new-session' } };
  h.emitSession(session);
  rejectRead(new SecureStorageUnavailableError());
  await h.flush();
  assert.equal(h.value().session, session);
  assert.equal(h.value().initializationError, '');
  assert.deepEqual(h.storageWrites, []);
  h.unmount();
});

test('sign-in and demo remain free even with old store environment keys present', async () => {
  const env = { EXPO_PUBLIC_RC_ANDROID_KEY: 'legacy', EXPO_PUBLIC_RC_IOS_KEY: 'legacy' };
  for (const platform of ['android', 'ios', 'web']) {
    const h = harness({ platform, env });
    await h.flush();
    assert.equal(h.value().demo, true);
    const user = { id: 'learner' };
    h.emitSession({ user });
    await h.flush();
    assert.equal(h.value().session.user, user);
    for (const name of ['plan', 'refreshPlan', 'storeEnabled', 'configureStore', 'preparePurchases']) {
      assert.equal(name in h.value(), false);
    }
    h.unmount();
  }
});

test('choosing demo immediately fences an in-flight foreground restore while local storage is pending', async () => {
  const disk = Promise.withResolvers(), request = Promise.withResolvers();
  const h = harness({ saved: { onboarded: '1' }, onWrite: () => disk.promise });
  await h.flush();
  h.setAuthRead(() => request.promise);
  h.foreground();
  const entering = h.value().startDemo();
  request.resolve({ user: { id: 'old-account' } });
  await h.flush();
  assert.equal(h.value().session, null);
  disk.resolve();
  await entering;
  await h.flush();
  assert.equal(h.value().demo, true);
  h.unmount();
});

test('a failed demo write keeps auth refresh available and a newer explicit login still wins', async () => {
  const disk = Promise.withResolvers();
  const h = harness({ saved: { onboarded: '1' }, onWrite: () => disk.promise });
  await h.flush();
  const entering = h.value().startDemo();
  disk.reject(new Error('disk full'));
  await assert.rejects(entering, /disk full/);
  h.setAuthRead(async () => ({ user: { id: 'restored' } }));
  h.foreground();
  await h.flush();
  assert.equal(h.value().session.user.id, 'restored');
  h.unmount();

  const slow = Promise.withResolvers();
  const b = harness({ saved: {}, onWrite: () => slow.promise });
  await b.flush();
  const wait = b.value().startDemo();
  b.emitSession({ user: { id: 'verified-account' } });
  slow.resolve();
  await wait;
  await b.flush();
  assert.equal(b.value().session.user.id, 'verified-account');
  assert.equal(b.value().demo, false);
  b.unmount();
});
