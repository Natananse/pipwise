const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const fs = require('node:fs');
const path = require('node:path');

const tick = () => new Promise(resolve => setImmediate(resolve));

// Use names from the installed SDK specs so a misspelled native guard
// cannot silently disable every ad in an otherwise compatible build.
const specs = path.resolve('node_modules/react-native-google-mobile-ads/src/specs/modules');
const nativeModules = new Set(fs.readdirSync(specs).filter(file => file.endsWith('.ts')).flatMap(file =>
  Array.from(fs.readFileSync(path.join(specs, file), 'utf8').matchAll(/['"](RN(?:GoogleMobileAds|App)\w*Module)['"]/g), match => match[1])));

// Drive the real controller with fake native events. Never request actual ads.
function setup({ mode = 'test', manifest = { mode }, dev = false, expoGo = false, missingSdk = false } = {}) {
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
    TestIds: { REWARDED: 'test-unit', NATIVE: 'native-test-unit' },
    NativeAdChoicesPlacement: { TOP_RIGHT: 1 },
    NativeAd: {
      async createForAdRequest(id, options) {
        assert.equal(options.requestNonPersonalizedAdsOnly, true);
        assert.equal(options.adChoicesPlacement, 1);
        assert.equal(options.startVideoMuted, true);
        events.push(id);
        return { destroy() { events.push('destroy'); } };
      },
    },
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
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: { ads: manifest } } } },
    expo: { isRunningInExpoGo: () => expoGo },
    'react-native': { AppState: appState, TurboModuleRegistry: { get(name) {
      return missingSdk || !nativeModules.has(name) ? null : {};
    } } },
    get 'react-native-google-mobile-ads'() {
      if (missingSdk) events.push('unsafe SDK evaluation');
      return sdk;
    },
  }, {
    __DEV__: dev, AbortController,
    process: { env: { EXPO_PUBLIC_ADMOB_MODE: mode } },
    setTimeout(fn, ms) { timers.set(ms, fn); return ms; },
    clearTimeout(ms) { timers.delete(ms); },
  })('src/ads/learningAds.android');
  const show = signal => api.showBonusAd(() => events.push('credit'), signal);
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

test('both debug and release preview select test inventory and never reward a failed show', async () => {
  for (const dev of [true, false]) {
    const { events, listeners, sdk, show } = setup({ dev });
    const create = sdk.RewardedAd.createForAdRequest;
    sdk.RewardedAd.createForAdRequest = (...args) => ({
      ...create(...args), show: async () => { throw new Error('Unable to present'); },
    });
    const result = show();
    await tick();
    listeners.loaded();
    assert.equal(await result, 'unavailable');
    assert.equal(events[3], 'test-unit');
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
  assert.equal(attempts, 1);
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

test('missing native SDK and Expo Go skip all initialization', async () => {
  for (const expoGo of [true, false]) {
    const { api, show, events } = setup({ expoGo, missingSdk: true });
    await api.refreshAdConsent();
    assert.equal(api.supportsLearningAds, false);
    assert.equal(await show(), 'unavailable');
    assert.equal(await api.showAdPrivacyOptions(), 'not-required');
    assert.deepEqual(events, []);
  }
});

test('web and iOS neither load the native SDK nor issue rewards', async () => {
  const api = local()('src/ads/learningAds');
  assert.equal(api.supportsLearningAds, false);
  assert.equal(await api.showBonusAd(() => assert.fail('Unexpected reward')), 'unavailable');
  assert.equal(await api.showAdPrivacyOptions(), 'not-required');
  assert.equal(await api.loadLearnAd(new AbortController().signal), null);
});

test('native placement shares consent and initialization, invalidates on privacy changes and checks every request', async () => {
  const { api, events, info, listeners, show } = setup();
  const signal = new AbortController().signal;
  const result = await api.loadLearnAd(signal);
  assert.deepEqual(events, ['update', 'consent', 'initialize', 'native-test-unit']);
  const unsubscribe = api.onPrivacyChange(() => result.ad.destroy());
  assert.equal(await api.showAdPrivacyOptions(), 'shown');
  unsubscribe();
  assert.deepEqual(events.slice(-2), ['destroy', 'privacy']);
  info.canRequestAds = false;
  assert.equal(await api.loadLearnAd(signal), null);
  assert.equal(events.filter(x => x === 'native-test-unit').length, 1);
  info.canRequestAds = true;
  const watching = show();
  await tick();
  listeners.error();
  assert.equal(await watching, 'unavailable');
  assert.equal(events.filter(x => x === 'initialize').length, 1);
});

test('native no fill and offline return no placement, aborted and expired loads release late ads', async () => {
  for (const reason of ['no fill', 'offline', 'abort', 'timeout']) {
    const { api, sdk, timers, events } = setup();
    const owner = new AbortController();
    const delayed = Promise.withResolvers();
    sdk.NativeAd.createForAdRequest = () => delayed.promise;
    const result = api.loadLearnAd(owner.signal);
    await tick();
    if (reason === 'timeout') timers.get(20000)();
    else if (reason === 'abort') owner.abort();
    else delayed.reject(new Error(reason));
    assert.equal(await result, null);
    delayed.resolve({ destroy() { events.push('destroy'); } });
    await tick();
    assert.equal(events.includes('destroy'), ['abort', 'timeout'].includes(reason));
    assert.equal(timers.size, 0);
  }
});

test('off, missing, inconsistent and development production configurations do not import the SDK', async () => {
  for (const options of [
    { mode: 'off' }, { mode: 'invalid' }, { mode: 'production' }, { manifest: {} },
    { mode: 'production', dev: true, manifest: { mode: 'production', nativeUnit: 'ignored', rewardedUnit: 'ignored' } },
    { mode: 'test', manifest: { mode: 'production' } }, { expoGo: true },
  ]) {
    const { api, events, show } = setup(options);
    await api.refreshAdConsent();
    assert.equal(api.supportsLearningAds, false);
    assert.equal(await api.loadLearnAd(new AbortController().signal), null);
    assert.equal(await show(), 'unavailable');
    assert.deepEqual(events, []);
  }
});

test('test ads have a sample app ID, automatic measurement is delayed and store builds ship without the SDK', () => {
  const { expo } = require('../app.json');
  const { build } = require('../eas.json');
  const { withAndroidAds, androidAds } = require('../plugins/adConfig.cjs');
  const google = 'react-native-google-mobile-ads';
  const plugin = config => config.plugins.find(entry => entry[0] === google);
  const preview = withAndroidAds(expo, build.preview.env);
  assert.deepEqual(plugin(preview), [google, { androidAppId: 'ca-app-pub-3940256099942544~3347511713', delayAppMeasurementInit: true }]);
  assert.equal(preview.extra.ads.mode, 'test');
  assert.equal(build.production.env.EXPO_PUBLIC_ADMOB_MODE, 'off');
  assert.equal(build.testflight.env.EXPO_PUBLIC_ADMOB_MODE, 'off');
  for (const env of [{}, build.production.env, build.testflight.env, { ...build.preview.env, EAS_BUILD_PLATFORM: 'ios' }]) {
    assert.equal(plugin(withAndroidAds(expo, env)), undefined);
    assert.equal(androidAds(env).mode, 'off');
  }
  const invalid = { EXPO_PUBLIC_ADMOB_MODE: 'production', ADMOB_PRODUCTION_ENABLED: '1', EAS_BUILD_PROFILE: 'production' };
  assert.equal(androidAds(invalid).mode, 'off');
  assert.equal(androidAds({ ...invalid, ADMOB_ANDROID_APP_ID: plugin(preview)[1].androidAppId }).mode, 'off');
  assert.equal(androidAds({ ...build.preview.env, EAS_BUILD_PROFILE: 'production' }).mode, 'off');
});
