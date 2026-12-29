const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const checker = import('../scripts/check-beta.mjs');
const publicEnv = {
  EXPO_PUBLIC_NEON_AUTH_URL: 'https://ep-pipwise-test.neonauth.us-east-2.aws.neon.tech/neondb/auth',
  EXPO_PUBLIC_APP_API_URL: 'https://pipwise-beta.expo.app',
};
const app = {
  expo: {
    name: 'PipWise', slug: 'pipwise', version: '1.2.0', scheme: 'pipwise',
    android: { package: 'io.pipwise.app' }, ios: { bundleIdentifier: 'io.pipwise.app' },
    extra: { eas: { projectId: '65b6f1aa-e283-46bd-8c3c-ad8ba7205c4b' } },
    plugins: [['react-native-google-mobile-ads', {
      androidAppId: 'ca-app-pub-3677004432811896~1103366397', delayAppMeasurementInit: true,
    }]],
  },
};
const releaseProfile = (distribution, environment) => ({
  distribution, environment, developmentClient: false, autoIncrement: true,
  env: { EXPO_PUBLIC_PREVIEW_ONBOARDING: '0' },
});
const androidProfile = (distribution, buildType, live) => {
  const profile = releaseProfile(distribution, 'production');
  profile.env.EXPO_PUBLIC_ADMOB_LIVE = live;
  return { ...profile, android: { buildType } };
};
const easFixture = () => ({
  cli: { appVersionSource: 'remote' },
  build: {
    preview: androidProfile('internal', 'apk', '0'),
    testflight: releaseProfile('store', 'production'),
    production: androidProfile('store', 'app-bundle', '1'),
  },
});

test('the checked-in profiles produce standalone Android and physical-device iOS distributions', async () => {
  const { checkBetaConfig } = await checker;
  const config = JSON.parse(fs.readFileSync('eas.json', 'utf8'));
  const actualApp = JSON.parse(fs.readFileSync('app.json', 'utf8'));
  assert.equal(actualApp.expo.version, '1.2.0');
  for (const profile of ['preview', 'testflight', 'production']) {
    const result = checkBetaConfig({ appConfig: actualApp, easConfig: config, env: publicEnv, profile });
    assert.deepEqual(result.errors, [], `${profile}: ${result.errors.join('; ')}`);
  }
});

test('Android preflight requires an explicit ad mode and catches platform overrides even in a combined check', async () => {
  const { checkBetaConfig } = await checker;
  for (const profile of ['preview', 'production']) {
    const easConfig = easFixture();
    const build = easConfig.build[profile];
    const expected = profile === 'preview' ? '0' : '1';
    const wrong = expected === '0' ? '1' : '0';
    const env = { ...publicEnv, EXPO_PUBLIC_ADMOB_LIVE: expected };
    const check = platform => checkBetaConfig({ appConfig: app, easConfig, env, profile, platform }).errors.join('\n');
    for (const value of [undefined, wrong, true, Number(expected), '']) {
      build.env.EXPO_PUBLIC_ADMOB_LIVE = value;
      assert.match(check('android'), /EXPO_PUBLIC_ADMOB_LIVE/);
    }
    build.env.EXPO_PUBLIC_ADMOB_LIVE = expected;
    build.android.env = { EXPO_PUBLIC_ADMOB_LIVE: wrong };
    assert.match(check('all'), /EXPO_PUBLIC_ADMOB_LIVE/);
    assert.equal(check('ios'), '');
    build.android.env = { EXPO_PUBLIC_ADMOB_LIVE: expected, EXPO_PUBLIC_SMTP_PASSWORD: 'hidden-value' };
    const errors = check('android');
    assert.match(errors, /EXPO_PUBLIC_SMTP_PASSWORD/);
    assert.doesNotMatch(errors, /hidden-value/);
  }
});

test('Android preflight protects the installed app, remote version counter and deferred AdMob initialization', async () => {
  const { checkBetaConfig } = await checker;
  const check = appConfig => checkBetaConfig({ appConfig, easConfig: easFixture(), env: publicEnv }).errors.join('\n');
  const changed = structuredClone(app);
  changed.expo.android.package = 'io.pipwise.other';
  changed.expo.extra.eas.projectId = '12345678-1234-4234-8234-123456789abc';
  assert.match(check(changed), /android.package/);
  assert.match(check(changed), /projectId/);
  const [[plugin, settings]] = app.expo.plugins;
  for (const plugins of [undefined, [plugin], [...app.expo.plugins, plugin],
    [[plugin, { ...settings, androidAppId: 'unexpected-value' }]],
    [[plugin, { ...settings, delayAppMeasurementInit: false }]]]) {
    const errors = check({ expo: { ...app.expo, plugins } });
    assert.match(errors, /androidAppId/);
    assert.doesNotMatch(errors, /unexpected-value/);
  }
});

test('Android versionCode must increment and custom Gradle commands cannot swap an APK for a Play bundle', async () => {
  const { checkBetaConfig } = await checker;
  for (const profile of ['preview', 'production']) {
    const easConfig = easFixture();
    const build = easConfig.build[profile];
    const check = () => checkBetaConfig({ appConfig: app, easConfig, env: publicEnv, profile, platform: 'android' }).errors.join('\n');
    delete build.autoIncrement;
    assert.match(check(), /autoIncrement/);
    build.autoIncrement = true;
    for (const value of [false, 'version']) {
      build.android.autoIncrement = value;
      assert.match(check(), /versionCode/);
    }
    build.android.autoIncrement = 'versionCode';
    build.android.gradleCommand = profile === 'preview' ? ':app:assembleRelease' : ':app:bundleRelease';
    assert.equal(check(), '');
    build.android.gradleCommand = profile === 'production' ? ':app:assembleRelease' : ':app:bundleRelease';
    build.android.buildType = profile === 'production' ? 'apk' : 'app-bundle';
    assert.match(check(), /gradleCommand/);
    assert.match(check(), /buildType/);
  }
  const errors = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: publicEnv, profile: 'testflight', platform: 'android' }).errors;
  assert.match(errors.join('\n'), /TestFlight is for iOS/);
});

test('preflight catches a development APK, mismatched environment, or simulator-only iPhone build', async () => {
  const { checkBetaConfig } = await checker;
  const easConfig = easFixture();
  easConfig.build.preview.developmentClient = true;
  easConfig.build.preview.android = { buildType: 'app-bundle', gradleCommand: ':app:assembleDebug' };
  easConfig.build.preview.env.EXPO_PUBLIC_PREVIEW_ONBOARDING = '1';
  easConfig.build.preview.environment = 'preview';
  const errors = checkBetaConfig({ appConfig: app, easConfig, env: publicEnv }).errors.join('\n');
  assert.match(errors, /standalone/);
  assert.match(errors, /buildType to apk/);
  assert.match(errors, /assembleRelease/);
  assert.match(errors, /returning-user/);
  assert.match(errors, /environment to production/);
  easConfig.build.testflight.ios = { simulator: true };
  assert.match(checkBetaConfig({ appConfig: app, easConfig, env: publicEnv, profile: 'testflight' }).errors.join('\n'), /physical iPhones/);
});

test('Neon Auth and the application backend are required without a Data API', async () => {
  const { checkBetaConfig } = await checker;
  const check = env => checkBetaConfig({ appConfig: app, easConfig: easFixture(), env }).errors;
  assert.deepEqual(check(publicEnv), []);
  for (const name of Object.keys(publicEnv)) {
    assert(check({ ...publicEnv, [name]: '' }).some(error => error.includes(name)));
  }
  const obsolete = check({ EXPO_PUBLIC_SUPABASE_URL: 'https://old-project.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'old-public-key' });
  assert(obsolete.some(error => error.includes('EXPO_PUBLIC_NEON_AUTH_URL')));
  assert(obsolete.some(error => error.includes('EXPO_PUBLIC_APP_API_URL')));
  const fallback = { EXPO_PUBLIC_NEON_AUTH_URL: publicEnv.EXPO_PUBLIC_NEON_AUTH_URL, EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://pipwise-beta.expo.app/native-auth.html' };
  assert(check(fallback).some(error => error.includes('EXPO_PUBLIC_APP_API_URL')));
});

test('release endpoint checks reject local, insecure, placeholder, or credential-bearing URLs without printing them', async () => {
  const { checkBetaConfig } = await checker;
  const invalidUrls = [
    'http://ep-pipwise-test.neon.tech/neondb/auth', 'https://localhost/neondb/auth',
    'https://192.168.1.4', 'https://your-neon-auth-host/neondb/auth', 'https://example.com',
    'https://169.254.2.3', 'https://100.64.0.1', 'https://[::1]',
    'https://[::ffff:127.0.0.1]', 'https://auth.localhost',
    'https://user:private-password@ep-pipwise-test.neon.tech/neondb/auth',
    'https://ep-pipwise-test.neon.tech/neondb/auth?token=private-token',
    'https://ep-pipwise-test.neon.tech/neondb/auth#private-token', 'not a URL', 42,
  ];
  for (const name of Object.keys(publicEnv)) {
    for (const url of invalidUrls) {
      const errors = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: { ...publicEnv, [name]: url } }).errors;
      assert(errors.some(error => error.includes(name) && error.includes('public HTTPS')));
      if (typeof url === 'string') assert.equal(errors.join('\n').includes(url), false, 'diagnostics must not print supplied values');
    }
  }
});

test('release preflight rejects privileged public variable names without exposing their values', async () => {
  const { checkBetaConfig } = await checker;
  for (const name of ['EXPO_PUBLIC_DATABASE_URL', 'EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_SECRET', 'EXPO_PUBLIC_OPENAI_API_KEY', 'EXPO_PUBLIC_SMTP_PASSWORD', 'EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY']) {
    const errors = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: { ...publicEnv, [name]: 'sensitive-test-value' } }).errors;
    assert(errors.some(error => error.includes(name) && error.includes('server environment')));
    assert.equal(errors.join('\n').includes('sensitive-test-value'), false);
  }
  const safe = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: { ...publicEnv, EXPO_PUBLIC_RC_ANDROID_KEY: 'goog_public-sdk-key', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_public-key' } });
  assert.deepEqual(safe.errors, []);
});

test('Auth URLs need the service path and explicit backend URLs need an origin', async () => {
  const { checkBetaConfig } = await checker;
  const check = env => checkBetaConfig({ appConfig: app, easConfig: easFixture(), env }).errors;
  for (const value of [new URL(publicEnv.EXPO_PUBLIC_NEON_AUTH_URL).origin, publicEnv.EXPO_PUBLIC_APP_API_URL, `${publicEnv.EXPO_PUBLIC_NEON_AUTH_URL}/callback`]) {
    const errors = check({ ...publicEnv, EXPO_PUBLIC_NEON_AUTH_URL: value });
    assert(errors.some(error => error.includes('EXPO_PUBLIC_NEON_AUTH_URL')));
    assert(!errors.join('\n').includes(value));
  }
  assert.deepEqual(check({ ...publicEnv, EXPO_PUBLIC_NEON_AUTH_URL: `${publicEnv.EXPO_PUBLIC_NEON_AUTH_URL}/` }), []);
  assert(check({ ...publicEnv, EXPO_PUBLIC_APP_API_URL: `${publicEnv.EXPO_PUBLIC_APP_API_URL}/api/feedback` }).some(error => error.includes('EXPO_PUBLIC_APP_API_URL')));
});

test('the selected EAS build environment overrides local Neon endpoints', async () => {
  const { checkBetaConfig } = await checker;
  const easConfig = easFixture();
  easConfig.build.preview.env.EXPO_PUBLIC_NEON_AUTH_URL = 'http://localhost/auth';
  const result = checkBetaConfig({ appConfig: app, easConfig, env: publicEnv });
  assert(result.errors.some(error => error.includes('EXPO_PUBLIC_NEON_AUTH_URL')));
  assert.equal(result.errors.some(error => error.includes('EXPO_PUBLIC_APP_API_URL')), false);
});

test('social login stays off by default and enabled providers require the deployed HTTPS return page', async () => {
  const { checkBetaConfig } = await checker;
  const check = env => checkBetaConfig({ appConfig: app, easConfig: easFixture(), env });
  assert(check(publicEnv).warnings.some(warning => warning.includes('disabled by default')));
  for (const flag of ['EXPO_PUBLIC_GOOGLE_AUTH_ENABLED', 'EXPO_PUBLIC_APPLE_AUTH_ENABLED']) {
    const enabled = { ...publicEnv, [flag]: '1' };
    assert(check(enabled).errors.some(error => error.includes('EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL')));
    const valid = check({ ...enabled, EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://pipwise--beta.expo.app/native-auth.html' });
    assert.deepEqual(valid.errors, []);
    assert(valid.warnings.some(warning => warning.includes('physical devices')));
    for (const invalid of ['true', 1, 'yes']) {
      assert(check({ ...publicEnv, [flag]: invalid }).errors.some(error => error.includes(flag)));
    }
  }
});

test('native social return URLs reject unsafe addresses and unexpected paths without exposing values', async () => {
  const { checkBetaConfig } = await checker;
  const invalidUrls = [
    '', 'http://pipwise--beta.expo.app/native-auth.html', 'pipwise://auth-callback',
    'https://localhost/native-auth.html', 'https://192.168.1.4/native-auth.html',
    'https://example.com/native-auth.html', 'https://pipwise--beta.expo.app/auth-callback',
    'https://pipwise--beta.expo.app/native-auth.html/other',
    'https://user:private-password@pipwise--beta.expo.app/native-auth.html',
    'https://pipwise--beta.expo.app/native-auth.html?token=private-token',
    'https://pipwise--beta.expo.app/native-auth.html#private-token', 42,
  ];
  for (const value of invalidUrls) {
    const errors = checkBetaConfig({
      appConfig: app, easConfig: easFixture(),
      env: { ...publicEnv, EXPO_PUBLIC_GOOGLE_AUTH_ENABLED: '1', EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: value },
    }).errors;
    assert(errors.some(error => error.includes('EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL')));
    if (typeof value === 'string' && value) assert.equal(errors.join('\n').includes(value), false);
  }
});

test('iOS release profiles require Apple as an equivalent option when Google is enabled', async () => {
  const { checkBetaConfig } = await checker;
  const env = {
    ...publicEnv, EXPO_PUBLIC_GOOGLE_AUTH_ENABLED: '1',
    EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://pipwise--beta.expo.app/native-auth.html',
  };
  for (const profile of ['testflight', 'production']) {
    const result = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env, profile });
    assert(result.errors.some(error => error.includes('EXPO_PUBLIC_APPLE_AUTH_ENABLED') && error.includes('4.8')));
    assert.deepEqual(checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: { ...env, EXPO_PUBLIC_APPLE_AUTH_ENABLED: '1' }, profile }).errors, []);
  }
  const easConfig = easFixture();
  easConfig.build.testflight.env.EXPO_PUBLIC_APPLE_AUTH_ENABLED = '0';
  assert(checkBetaConfig({ appConfig: app, easConfig, env: { ...env, EXPO_PUBLIC_APPLE_AUTH_ENABLED: '1' }, profile: 'testflight' }).errors.some(error => error.includes('EXPO_PUBLIC_APPLE_AUTH_ENABLED')));
});

test('Android-only production supports Google without Apple and accepts explicit platform selection', async () => {
  const { checkBetaConfig } = await checker;
  const env = {
    ...publicEnv, EXPO_PUBLIC_GOOGLE_AUTH_ENABLED: '1', EXPO_PUBLIC_APPLE_AUTH_ENABLED: '0',
    EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://pipwise--beta.expo.app/native-auth.html',
  };
  const options = { appConfig: app, easConfig: easFixture(), env, profile: 'production' };
  assert.deepEqual(checkBetaConfig({ ...options, platform: 'android' }).errors, []);
  for (const platform of ['ios', 'all']) {
    assert(checkBetaConfig({ ...options, platform }).errors.some(error => error.includes('EXPO_PUBLIC_APPLE_AUTH_ENABLED')));
  }
  assert.deepEqual(checkBetaConfig({ ...options, profile: 'preview' }).errors, []);
});

test('unsupported target platforms are rejected with an actionable diagnostic', async () => {
  const { checkBetaConfig } = await checker;
  for (const platform of ['', 'web', 'constructor', '__proto__', 42]) {
    const result = checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: publicEnv, platform });
    assert(result.errors.some(error => error.includes('android, ios, or all')));
  }
});

test('an unlinked Expo project gives concrete login/init instructions without an account lookup', async () => {
  const { checkBetaConfig } = await checker;
  const unlinked = structuredClone(app);
  delete unlinked.expo.extra;
  const result = checkBetaConfig({ appConfig: unlinked, easConfig: easFixture(), env: publicEnv });
  assert(result.errors.some(error => error.includes('eas-cli@latest login') && error.includes('eas-cli@latest init')));
  assert(result.warnings.some(warning => warning.includes('email delivery')));
});

test('unsupported profiles and malformed configuration produce actionable failures', async () => {
  const { checkBetaConfig } = await checker;
  for (const profile of ['unknown', 'constructor', '__proto__']) {
    assert(checkBetaConfig({ appConfig: app, easConfig: easFixture(), env: publicEnv, profile }).errors.some(error => error.includes('Choose the preview')));
  }
  const invalid = checkBetaConfig({ appConfig: null, easConfig: null, env: { EXPO_PUBLIC_NEON_AUTH_URL: 42 } });
  assert(invalid.errors.some(error => error.includes('app.json')));
  assert(invalid.errors.some(error => error.includes('EXPO_PUBLIC_NEON_AUTH_URL')));
});
