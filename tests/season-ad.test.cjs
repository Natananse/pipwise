const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const tick = () => new Promise(resolve => setImmediate(resolve));

// Drive the real controller with fake native events. Never request actual ads.
function setup({ live = false, dev = false, expoGo = false, missingSdk = false } = {}) {
  const events = [];
  const timers = new Map();
  const info = { canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' };
  const subscribers = new Set();
  const appState = {
    currentState: 'active',
    addEventListener(event, listener) {
      assert.equal(event, 'change');
      subscribers.add(listener);
      return { remove: () => subscribers.delete(listener) };
    },
    change(state) {
      this.currentState = state;
      for (const notify of subscribers) notify(state);
    },
    get subscribed() { return subscribers.size; },
  };
  const listeners = {};
  const sdk = {
    MobileAds: () => ({ initialize: async () => { events.push('initialize'); } }),
    AdsConsent: {
      requestInfoUpdate: async () => { events.push('update'); return info; },
      getConsentInfo: async () => info,
      loadAndShowConsentFormIfRequired: async () => { events.push('consent'); return info; },
      showPrivacyOptionsForm: async () => { events.push('privacy'); },
    },
    AdEventType: { ERROR: 'error', CLOSED: 'closed' },
    RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
    TestIds: { REWARDED: 'test-unit' },
    RewardedAd: {
      createForAdRequest(id, options) {
        events.push(id);
        assert.equal(options.requestNonPersonalizedAdsOnly, true);
        return {
          addAdEventListener(type, fn) { listeners[type] = fn; },
          load() { events.push('load'); },
          async show() { events.push('show'); },
          destroy() { events.push('destroy'); },
        };
      },
    },
  };
  const api = local({
    expo: { isRunningInExpoGo: () => expoGo },
    'react-native': { AppState: appState, TurboModuleRegistry: { get(name) {
      assert.equal(name, 'RNGoogleMobileAdsModule');
      return missingSdk ? null : {};
    } } },
    get 'react-native-google-mobile-ads'() {
      if (missingSdk) events.push('unsafe SDK evaluation');
      return sdk;
    },
  }, {
    __DEV__: dev, AbortController,
    process: { env: { EXPO_PUBLIC_ADMOB_LIVE: live ? '1' : undefined } },
    setTimeout(fn, ms) { timers.set(ms, fn); return ms; },
    clearTimeout(ms) { timers.delete(ms); },
  })('src/ads/seasonAd.android');
  const show = signal => api.showSeasonAd(() => events.push('credit'), signal);
  return { api, appState, events, info, listeners, sdk, show, timers };
}

test('one opt-in shows one ad, credits once on reward and remains busy until close', async () => {
  const { api, events, listeners, show, timers } = setup();
  await api.refreshAdConsent();
  assert.deepEqual(events, ['update']);
  const result = show();
  assert.equal(await show(), 'busy');
  await tick();
  assert.deepEqual(events, ['update', 'consent', 'initialize', 'test-unit', 'load']);
  listeners.earned(); // invalid before presentation
  listeners.loaded();
  listeners.loaded();
  listeners.earned();
  listeners.earned();
  assert.deepEqual(events.slice(5), ['show', 'credit']);
  assert.equal(await api.showAdPrivacyOptions(), 'busy');
  listeners.closed();
  assert.equal(await result, 'earned');
  assert.equal(timers.size, 0);
  listeners.earned();
  listeners.error();
  assert.deepEqual(events.slice(5), ['show', 'credit', 'destroy']);
  const second = show();
  await tick();
  listeners.loaded();
  listeners.closed();
  assert.equal(await second, 'closed');
  assert.equal(events.filter(x => x === 'initialize').length, 1);
  assert.equal(events.filter(x => x === 'credit').length, 1);
});

test('missing inventory, timeout, cancellation and backgrounding never credit or show later', async () => {
  for (const failure of ['error', 'timeout', 'abort', 'background']) {
    const { appState, events, listeners, show, timers } = setup();
    const owner = new AbortController();
    const result = show(owner.signal);
    await tick();
    if (failure === 'error') listeners.error();
    if (failure === 'timeout') timers.get(20000)();
    if (failure === 'abort') owner.abort();
    if (failure === 'background') appState.currentState = 'background';
    listeners.loaded();
    listeners.earned();
    assert.equal(await result, ['abort', 'background'].includes(failure) ? 'closed' : 'unavailable');
    assert.deepEqual(events.slice(-2), ['load', 'destroy']);
    assert.equal(timers.size, 0);
  }
});

test('a quick background and return invalidates pending consent, initialization and loading', async () => {
  for (const phase of ['consent', 'initialization', 'load']) {
    const { appState, events, info, listeners, sdk, show, timers } = setup();
    const wait = Promise.withResolvers();
    if (phase === 'consent') sdk.AdsConsent.loadAndShowConsentFormIfRequired = () => wait.promise;
    if (phase === 'initialization') sdk.MobileAds = () => ({ initialize: () => wait.promise });
    const result = show();
    await tick();
    appState.change('background');
    appState.change('active');
    wait.resolve(info);
    assert.equal(await result, 'closed');
    if (phase === 'load') {
      listeners.loaded();
      listeners.earned();
    }
    await tick();
    assert.equal(events.includes('show'), false);
    assert.equal(events.includes('credit'), false);
    assert.equal(appState.subscribed, 0);
    assert.equal(timers.size, 0);
  }
});

test('an Android full-screen ad can outlive the timeout in another Activity and still earn exactly once', async () => {
  const { appState, events, listeners, show, timers, api } = setup();
  const result = show();
  await tick();
  listeners.loaded();
  appState.change('background');
  assert.equal(timers.has(300000), false);
  listeners.earned();
  appState.change('active');
  assert.equal(timers.has(300000), true);
  assert.equal(await show(), 'busy');
  assert.equal(await api.showAdPrivacyOptions(), 'busy');
  listeners.earned();
  listeners.closed();
  assert.equal(await result, 'earned');
  assert.equal(events.filter(event => event === 'credit').length, 1);
  assert.equal(appState.subscribed, 0);
  assert.equal(timers.size, 0);
});

test('only a production release selects the live unit and no build rewards a failed show', async () => {
  for (const dev of [true, false]) {
    const { events, listeners, sdk, show } = setup({ live: true, dev });
    const create = sdk.RewardedAd.createForAdRequest;
    sdk.RewardedAd.createForAdRequest = (...args) => ({
      ...create(...args), show: async () => { throw new Error('Unable to present'); },
    });
    const result = show();
    await tick();
    listeners.loaded();
    assert.equal(await result, 'unavailable');
    assert.equal(events[3], dev ? 'test-unit' : 'ca-app-pub-3677004432811896/2224876374');
    assert.equal(events.includes('credit'), false);
  }
});

test('UMP decisions apply to each request and privacy choices can be revisited', async () => {
  const { api, events, info, show } = setup();
  info.canRequestAds = false;
  assert.equal(await show(), 'unavailable');
  assert.equal(await api.showAdPrivacyOptions(), 'shown');
  info.privacyOptionsRequirementStatus = 'NOT_REQUIRED';
  assert.equal(await api.showAdPrivacyOptions(), 'not-required');
  assert.deepEqual(events, ['update', 'consent', 'privacy']);
});

test('failed consent refresh without a valid prior decision can be retried safely', async () => {
  const { events, info, sdk, show } = setup();
  info.canRequestAds = false;
  const update = sdk.AdsConsent.requestInfoUpdate;
  sdk.AdsConsent.requestInfoUpdate = async () => { throw new Error('offline'); };
  assert.equal(await show(), 'unavailable');
  assert.deepEqual(events, []);
  sdk.AdsConsent.requestInfoUpdate = update;
  assert.equal(await show(), 'unavailable');
  assert.deepEqual(events, ['update', 'consent']);
});

test('a stalled SDK initialization can be retried without reviving the old ad request', async () => {
  const { sdk, show, events, timers, listeners } = setup();
  const first = Promise.withResolvers();
  let attempts = 0;
  sdk.MobileAds = () => ({ initialize: () => ++attempts === 1 ? first.promise : Promise.resolve() });
  const stalled = show();
  await tick();
  timers.get(30000)();
  assert.equal(await stalled, 'unavailable');
  assert.equal(timers.size, 0);
  const retry = show();
  await tick();
  assert.equal(attempts, 2);
  first.resolve();
  await tick();
  assert.equal(events.filter(x => x === 'load').length, 1);
  listeners.loaded();
  listeners.earned();
  listeners.closed();
  assert.equal(await retry, 'earned');
  assert.equal(events.filter(x => x === 'credit').length, 1);
  assert.equal(timers.size, 0);
});

test('closing an offer during consent refresh or initialization frees the UI without showing an ad later', async () => {
  for (const stage of ['refresh', 'initialize']) {
    const { api, sdk, info, show, events, timers } = setup();
    const pending = Promise.withResolvers();
    if (stage === 'refresh') sdk.AdsConsent.requestInfoUpdate = () => pending.promise;
    else sdk.MobileAds = () => ({ initialize: () => pending.promise });
    const owner = new AbortController();
    const attempt = show(owner.signal);
    await tick();
    owner.abort();
    assert.equal(await attempt, 'closed');
    const privacy = api.showAdPrivacyOptions();
    pending.resolve(info);
    assert.equal(await privacy, 'shown');
    assert.equal(events.includes('load'), false);
    assert.equal(timers.size, 0);
  }
});

test('stalled reads of stored consent fail closed and do not block later privacy choices', async () => {
  for (const action of ['ad', 'privacy']) {
    const { api, sdk, show, events, timers } = setup();
    const read = sdk.AdsConsent.getConsentInfo;
    sdk.AdsConsent.getConsentInfo = () => new Promise(() => {});
    sdk.AdsConsent.requestInfoUpdate = async () => { throw new Error('offline'); };
    const stalled = action === 'ad' ? show() : api.showAdPrivacyOptions();
    await tick();
    timers.get(15000)();
    assert.equal(await stalled, 'unavailable');
    assert.equal(timers.size, 0);
    assert.deepEqual(events, []);
    sdk.AdsConsent.getConsentInfo = read;
    assert.equal(await api.showAdPrivacyOptions(), 'shown');
  }
});

test('timing out or cancelling a UMP form never stacks forms or starts an ad after dismissal', async () => {
  for (const action of ['ad', 'privacy', 'cancel']) {
    const { api, sdk, show, events, info, timers } = setup();
    const form = Promise.withResolvers();
    const owner = new AbortController();
    const privacy = sdk.AdsConsent.showPrivacyOptionsForm;
    sdk.AdsConsent.loadAndShowConsentFormIfRequired = () => form.promise;
    sdk.AdsConsent.showPrivacyOptionsForm = () => form.promise;
    const stalled = action === 'privacy' ? api.showAdPrivacyOptions() : show(owner.signal);
    await tick();
    if (action === 'cancel') owner.abort();
    else timers.get(300000)();
    assert.equal(await stalled, action === 'cancel' ? 'closed' : 'unavailable');
    assert.equal(timers.size, 0);
    assert.equal(await show(), 'busy');
    assert.equal(await api.showAdPrivacyOptions(), 'busy');
    form.resolve(info);
    await tick();
    sdk.AdsConsent.showPrivacyOptionsForm = privacy;
    assert.equal(await api.showAdPrivacyOptions(), 'shown');
    assert.deepEqual(events, ['update', 'privacy']);
  }
});

test('missing native SDK keeps the Android gate enabled, Expo Go skips it', async () => {
  for (const expoGo of [true, false]) {
    const { api, show, events } = setup({ expoGo, missingSdk: true });
    await api.refreshAdConsent();
    assert.equal(api.supportsSeasonAds, !expoGo);
    assert.equal(await show(), 'unavailable');
    assert.equal(await api.showAdPrivacyOptions(), expoGo ? 'not-required' : 'unavailable');
    assert.deepEqual(events, []);
  }
});

test('web and iOS neither load the native SDK nor issue rewards', async () => {
  const api = local()('src/ads/seasonAd');
  assert.equal(api.supportsSeasonAds, false);
  assert.equal(await api.showSeasonAd(() => assert.fail('Unexpected reward')), 'unavailable');
  assert.equal(await api.showAdPrivacyOptions(), 'not-required');
});

test('Pipwise production enables the live unit and defers measurement, preview stays on test ads', () => {
  const { expo } = require('../app.json');
  const { build } = require('../eas.json');
  const [, plugin] = expo.plugins.find(entry => entry[0] === 'react-native-google-mobile-ads');
  assert.equal(expo.android.package, 'io.pipwise.app');
  assert.equal(plugin.androidAppId, 'ca-app-pub-3677004432811896~1103366397');
  assert.equal(plugin.delayAppMeasurementInit, true);
  assert.equal(build.production.env.EXPO_PUBLIC_ADMOB_LIVE, '1');
  assert.equal(build.preview.env.EXPO_PUBLIC_ADMOB_LIVE, '0');
});
