const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const tick = () => new Promise(resolve => setImmediate(resolve));

// Drive the real controller with fake native events. Never request actual ads.
function setup({ live = false, dev = false, expoGo = false, missingSdk = false } = {}) {
  const events = [];
  const timers = new Map();
  const info = { canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' };
  const appState = { currentState: 'active' };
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
    'react-native': { AppState: appState },
    ...(!missingSdk && { 'react-native-google-mobile-ads': sdk }),
  }, {
    __DEV__: dev,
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

test('missing native SDK keeps the Android gate enabled, Expo Go skips it', async () => {
  for (const expoGo of [true, false]) {
    const { api, show, events } = setup({ expoGo, missingSdk: true });
    await api.refreshAdConsent();
    assert.equal(api.supportsSeasonAds, !expoGo);
    assert.equal(await show(), 'unavailable');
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
