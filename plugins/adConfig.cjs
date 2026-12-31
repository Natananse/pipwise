// Used by both Expo prebuild and native autolinking. Invalid input must
// leave the Android SDK (including its eager ContentProvider) out entirely.
const samplePublisher = 'ca-app-pub-3940256099942544';

function androidAds(env) {
  const off = { mode: 'off' };
  if (env.EAS_BUILD_PLATFORM === 'ios' || env.EAS_BUILD_PROFILE === 'testflight') return off;
  if (env.EXPO_PUBLIC_ADMOB_MODE === 'test') {
    if (env.EAS_BUILD_PROFILE === 'production') return off;
    return { mode: 'test', androidAppId: samplePublisher + '~3347511713' };
  }
  if (env.EXPO_PUBLIC_ADMOB_MODE !== 'production' ||
      env.EAS_BUILD_PROFILE !== 'production' || env.ADMOB_PRODUCTION_ENABLED !== '1') return off;
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const androidAppId = clean(env.ADMOB_ANDROID_APP_ID);
  const nativeUnit = clean(env.ADMOB_ANDROID_NATIVE_UNIT_ID);
  const rewardedUnit = clean(env.ADMOB_ANDROID_REWARDED_UNIT_ID);
  const publisher = /^(ca-app-pub-\d{16})~\d{10}$/.exec(androidAppId)?.[1];
  if (!publisher || publisher === samplePublisher || nativeUnit === rewardedUnit) return off;
  const validUnit = new RegExp('^' + publisher + '/[0-9]{10}$');
  if (!validUnit.test(nativeUnit) || !validUnit.test(rewardedUnit)) return off;
  return { mode: 'production', androidAppId, nativeUnit, rewardedUnit };
}

function withAndroidAds(config, env) {
  const { androidAppId, ...ads } = androidAds(env);
  const plugins = [...(config.plugins ?? [])];
  if (androidAppId) {
    plugins.push(['react-native-google-mobile-ads', { androidAppId, delayAppMeasurementInit: true }]);
  }
  return { ...config, plugins, extra: { ...config.extra, ads } };
}

module.exports = { androidAds, withAndroidAds };
