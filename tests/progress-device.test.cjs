const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const { randomUUID } = require('node:crypto');

const who = 'signed-in-user';
const url = 'https://api.example.test';
function accountService(options = {}) {
  const calls = [];
  let cancel;
  const create = local({
    'react-native': { Platform: { OS: 'android' } },
    './neonAuth': {
      getBackendCredentials: async owner => {
        assert.equal(owner, who);
        if (options.change) cancel(null);
        return { token: 'jwt-test', sessionToken: 'session-test' };
      },
      subscribeAuth(listener) { cancel = listener; return () => { cancel = null; }; },
    },
  }, {
    process: { env: { EXPO_PUBLIC_PROGRESS_SYNC: options.enabled ?? '1', EXPO_PUBLIC_APP_API_URL: options.url ?? url,
      EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: options.returnUrl } },
    AbortController,
    async fetch(endpoint, init) {
      calls.push({ endpoint, ...init });
      return Response.json(options.body ?? { backup: null }, { status: options.status ?? 200 });
    },
  });
  return { calls, ...create('src/lib/backupTransport') };
}

test('sync sends credentials only to the configured HTTPS origin and never follows redirects', async () => {
  const s = accountService();
  assert.equal(await s.inspectBackup(who), null);
  const { endpoint, headers, redirect, method, body } = s.calls[0];
  assert.equal(endpoint, url + '/api/progress-backup');
  assert.equal(headers.Authorization, 'Bearer jwt-test');
  assert.equal(headers['X-Pipwise-Session'], 'session-test');
  assert.equal(method, 'GET');
  assert.equal(redirect, 'error');
  assert.equal(body, undefined);
  const fallback = accountService({ url: '', returnUrl: url + '/auth-callback' });
  await fallback.inspectBackup(who);
  assert.equal(fallback.calls[0].endpoint, endpoint);
  for (const opts of [{ change:true }, { enabled:'0' }, { url:'http://unsafe.test' }, { url:'https://login:secret@example.test' }]) {
    const denied = accountService(opts);
    await assert.rejects(denied.inspectBackup(who));
    assert.equal(denied.calls.length, 0);
  }
});

test('only simulated price fields may leave a device, including inside each chart series', () => {
  const load = local();
  const { snapshotOf, validSnapshot } = load('src/lib/progressSync');
  const { createDemoMarket, decodeSavedMarket } = load('src/lib/demoMarket');
  const { initialWallet, openOrder } = load('src/lib/simulator');
  const { assets } = load('src/lib/market');
  const wallet = openOrder(initialWallet, assets[0], 'buy', 1, undefined, undefined, { pricingSource: 'moving-demo-v1' });
  const feed = createDemoMarket().serialize();
  const snapshot = snapshotOf({ completed: [], bookmarks: [], favorites: [], wallet }, undefined, undefined, JSON.stringify(feed));
  const state = feed.states[assets[0].symbol];
  const series = state.series['1m'];
  for (const section of [feed, feed.quotes, feed.quotes[assets[0].symbol], feed.states, state, state.series, series, series.candles[0]]) {
    section.extra = 'private';
    const prices = JSON.stringify(feed);
    assert.ok(decodeSavedMarket(prices), 'older device caches remain readable');
    assert.equal(validSnapshot({ ...snapshot, prices }), false);
    delete section.extra;
  }
});

test('stale and invalid responses are never reported as a successful sync', async () => {
  for (const [status, message] of [[401,'REAUTH'], [409,'CHANGED'], [413,'TOO_LARGE'], [503,'UNAVAILABLE']])
    await assert.rejects(accountService({ status }).inspectBackup(who), new RegExp(message));
  await assert.rejects(accountService({ body: { backup: { revision: randomUUID(), updatedAt: new Date().toISOString(), data: {} } } }).inspectBackup(who), /INVALID_PROGRESS/);
  await assert.rejects(accountService().removeBackup(who, randomUUID()), /UNAVAILABLE/);
});
