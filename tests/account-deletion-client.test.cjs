const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

function harness({ platform = 'android', env = { EXPO_PUBLIC_APP_API_URL: 'https://app.example.test' }, response = { ok: true, json: async () => ({ deleted: true }) }, storageFailure = false, beforeCredentials, timers = {} } = {}) {
  const events = [];
  const listeners = new Set();
  let currentRequest;
  let locked = false;
  const removeBehavior = { before: null, authFailure: false };
  const imports = {
    'react-native': { Platform: { OS: platform } },
    '@react-native-async-storage/async-storage': {
      getAllKeys: async () => ['pipswise.workspace.v1', 'pipwise-moving-demo-v1', 'pipwise.invite.code.v1', 'pipwise.market.v1', 'demo', 'onboarded', 'theme', 'unrelated.library'],
      multiRemove: async keys => { events.push(['removed', ...keys]); await removeBehavior.before?.(); if (storageFailure) throw new Error('Storage unavailable'); },
    },
    './accountDetails': { clearRegistrationAfterAccountDeletion: async () => events.push('registration cleared') },
    './learnerStorage': { accountStorageKeys: async (_keys, accountId) => [accountId] },
    './neonAuth': {
      clearAuthAfterAccountDeletion: async () => {
        if (removeBehavior.authFailure) throw new Error('private secure storage diagnostic');
        events.push('auth cleared');
      },
      lockAuthForAccountDeletion: () => { assert.equal(locked, false); locked = true; return () => { locked = false; }; },
      getAccountDeletionCredentials: async expected => {
        assert.equal(expected, 'account-a');
        await beforeCredentials?.();
        return { accountId: 'account-a', token: 'signed-jwt', sessionToken: 'session-proof' };
      },
      subscribeAuth: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    },
    './persistence': { pausePersistenceForAccountDeletion: async () => events.push('old writes drained') },
    './demoMarket': { createDemoMarket: () => ({ serialize: () => 'empty demo' }), demoMarket: { restore: value => events.push(value) } },
  };
  const client = local(imports, {
    AbortController, ...timers, process: { env },
    fetch: async (url, options) => { currentRequest = { url, ...options }; return response; },
  })('src/lib/accountDeletion');
  return { ...client, events, listeners, removeBehavior, locked: () => locked, request: () => currentRequest };
}

test('deletion client sends current bearer and session proof with confirmation, never an arbitrary account id', async () => {
  const h = harness();
  await h.requestAccountDeletion('account-a');
  const request = h.request();
  assert.equal(request.url, 'https://app.example.test/api/delete-account');
  assert.equal(request.method, 'POST');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers.Authorization, 'Bearer signed-jwt');
  assert.equal(request.headers['X-Pipwise-Session'], 'session-proof');
  assert.deepEqual(JSON.parse(request.body), { confirmation: 'DELETE' });
  assert.equal(h.listeners.size, 0);
  assert.deepEqual(h.events, [], 'request success itself never silently erases local storage');
});

test('a failed deletion preserves local data and reports recent authentication requirement', async () => {
  const h = harness({ response: { ok: false, json: async () => ({ error: { code: 'REAUTHENTICATION_REQUIRED', message: 'Sign in again.' } }) } });
  await assert.rejects(h.requestAccountDeletion('account-a'), error => error.code === 'REAUTHENTICATION_REQUIRED');
  assert.deepEqual(h.events, []);
  assert.equal(h.listeners.size, 0);
});

test('a stuck credential read times out without submitting a deletion when it later completes', { timeout: 5000 }, async () => {
  const credentials = Promise.withResolvers();
  let expire;
  const h = harness({
    beforeCredentials: () => credentials.promise,
    timers: { setTimeout(callback, ms) { assert.equal(ms, 20000); expire = callback; } },
  });
  const request = h.requestAccountDeletion('account-a');
  expire();
  await assert.rejects(request, /timed out.*No deletion request was sent/);
  assert.equal(h.listeners.size, 0);
  credentials.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.request(), undefined);
  assert.deepEqual(h.events, []);
});

test('a timeout after submission aborts the request and never treats a late response as confirmation', { timeout: 5000 }, async () => {
  const body = Promise.withResolvers();
  let expire;
  const h = harness({
    response: { ok: true, json: () => body.promise },
    timers: { setTimeout(callback, ms) { assert.equal(ms, 20000); expire = callback; } },
  });
  const request = h.requestAccountDeletion('account-a');
  await new Promise(resolve => setImmediate(resolve));
  expire();
  await assert.rejects(request, /check your account before retrying/);
  assert.equal(h.request().signal.aborted, true);
  assert.equal(h.listeners.size, 0);
  body.resolve({ deleted: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.events, []);
});

test('local deletion drains old writes, clears secure identity/draft and only app-owned keys', async () => {
  const h = harness();
  await h.clearDeletedAccountLocalData();
  assert.equal(h.events[0], 'old writes drained');
  assert.equal(h.events[1], 'auth cleared');
  assert.equal(h.events[2], 'registration cleared');
  assert.deepEqual([...h.events[3]], ['removed', 'pipswise.workspace.v1', 'pipwise-moving-demo-v1', 'pipwise.invite.code.v1', 'pipwise.market.v1', 'demo', 'onboarded', 'theme']);
  assert.equal(h.events[4], 'empty demo');
});

test('failed local erase remains retryable and never reports a reset demo as completed', async () => {
  const h = harness({ storageFailure: true });
  await assert.rejects(h.clearDeletedAccountLocalData(), /Storage unavailable/);
  assert.ok(!h.events.includes('empty demo'));
});

test('a secure storage failure still erases the deleted account records, waits for completion and permits retry', async () => {
  const h = harness();
  h.removeBehavior.authFailure = true;
  let release;
  h.removeBehavior.before = () => new Promise(resolve => { release = resolve; });
  const erasing = h.clearDeletedAccountLocalData('account-a');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.locked(), true);
  assert.deepEqual(h.events, ['old writes drained', 'registration cleared', ['removed', 'account-a']]);
  release();
  await assert.rejects(erasing, e => /retry/.test(e.message) && !/private/.test(e.message));
  assert.equal(h.locked(), false);
  assert.ok(!h.events.includes('empty demo'));
  h.removeBehavior.authFailure = false;
  h.removeBehavior.before = null;
  await h.clearDeletedAccountLocalData('account-a');
  assert.equal(h.events.at(-1), 'empty demo');
});

test('native deletion rejects local and insecure service endpoints; web uses its same-origin API', () => {
  for (const url of ['http://app.example.test', 'https://127.0.0.1', 'https://192.168.1.1', 'https://localhost', 'https://user:secret@app.example.test']) {
    assert.throws(() => harness({ env: { EXPO_PUBLIC_APP_API_URL: url } }).accountDeletionEndpoint(), /unavailable/);
  }
  assert.equal(harness({ platform: 'web', env: {} }).accountDeletionEndpoint(), '/api/delete-account');
});

test('sign-out while checking credentials cancels the deletion before submission', async () => {
  const credentials = Promise.withResolvers();
  const h = harness({ beforeCredentials: () => credentials.promise });
  const request = h.requestAccountDeletion('account-a');
  h.listeners.forEach(listener => listener(null));
  credentials.resolve();
  await assert.rejects(request, /account changed/);
  assert.equal(h.request(), undefined);
  assert.equal(h.listeners.size, 0);
});

test('a confirmed deletion after an account switch reports the deleted account without erasing the new account', async () => {
  let finishResponse;
  const h = harness({ response: { ok: true, json: () => new Promise(resolve => { finishResponse = resolve; }) } });
  const request = h.requestAccountDeletion('account-a');
  await new Promise(resolve => setImmediate(resolve));
  h.listeners.forEach(listener => listener({ user: { id: 'account-b' } }));
  finishResponse({ deleted: true });
  await assert.rejects(request, error => error.code === 'DELETED_ACCOUNT_CHANGED' && error.deletedAccountId === 'account-a');
  assert.deepEqual(h.events, []);
});

test('overlapping UI retries share one physical erase and keep Auth locked until it finishes', async () => {
  const h = harness();
  let release;
  h.removeBehavior.before = () => new Promise(resolve => { release = resolve; });
  const first = h.clearDeletedAccountLocalData('account-a');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.locked(), true);
  const retry = h.clearDeletedAccountLocalData('account-a');
  assert.equal(first, retry);
  assert.equal(h.events.filter(event => Array.isArray(event) && event[0] === 'removed').length, 1);
  release();
  await Promise.all([first, retry]);
  assert.equal(h.locked(), false);
  assert.equal(h.events.filter(event => event === 'empty demo').length, 1);
});
