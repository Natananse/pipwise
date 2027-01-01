const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function root({ authError = '', workspaceError = '', priceError = '', top = '(tabs)' } = {}) {
  const registered = new Map();
  const passthrough = ({ children }) => React.createElement('div', null, children);
  const iconFont = { ionicons: 'ionicons-font-asset' };
  const imports = {
    react: { ...React, default: React },
    '@expo/vector-icons': { Ionicons: { font: iconFont } },
    '@expo-google-fonts/noto-sans-ethiopic/500Medium': { NotoSansEthiopic_500Medium: 'ethiopic' },
    'expo-font': { useFonts(map) { for (const [key, value] of Object.entries(map)) registered.set(key, value); return [true, null]; } },
    '../ads/learningAds': { refreshAdConsent: async () => {} },
    '../lib/pendingPuzzle': {},
    'expo-router': { useGlobalSearchParams: () => ({}), Slot: () => React.createElement('span', { 'data-icon': true }, registered.has('ionicons') ? '\uf100' : ''), useRouter: () => ({}), useSegments: () => [top] },
    'expo-splash-screen': { preventAutoHideAsync: async () => {}, hide() {} },
    'react-native': { View: passthrough, ScrollView: passthrough, StyleSheet: { absoluteFill: {} } },
    'react-native-safe-area-context': { SafeAreaProvider: passthrough, SafeAreaView: passthrough },
    '../components/LaunchSplash': { LaunchSplash: () => null },
    '../components/ScreenSystemBars': { AndroidNavigationBar: () => React.createElement('span', { 'data-navigation-owner': true }) },
    '../components/WelcomeArtwork': { WelcomeArtwork: () => null },
    '../components/OrientationCoordinator': { OrientationCoordinator: () => null, OrientationScope: () => null, PortraitRouteGuard: passthrough, PortraitStartupGate: passthrough },
    '../components/design': { AppButton: ({ label }) => React.createElement('button', null, label), Label: passthrough },
    '../lib/onboarding': { hasCompleteOnboardingAnswers: () => true },
    '../lib/session': { SessionProvider: passthrough, useSession: () => ({ ready: true, demo: true, onboarded: true, canContinueOffline: !!authError, initializationError: authError }) },
    '../lib/startup': { startupRedirect: () => null },
    '../lib/persistence': { resumePersistenceAfterAccountDeletion() {} },
    '../lib/learnerStorage': {}, '../lib/startupTasks': {},
    '../lib/theme': { ThemeProvider: passthrough, ThemeSurface: passthrough },
    '../lib/backupBoundary': { BackupBoundary: passthrough }, '../lib/backupStorage': {},
    '../lib/learnerRecords': { LearnerProvider: passthrough },
    '../lib/virtualChallengeProvider': { VirtualChallengeProvider: passthrough },
    '../lib/workspace': { CURRENT_ONBOARDING_VERSION: 1, WorkspaceProvider: passthrough, useWorkspace: () => ({ loaded: true, language: 'en', preferences: {}, onboardingVersion: 1, initializationError: workspaceError }) },
    '../lib/demoMarketProvider': { DemoMarketProvider: passthrough, useDemoMarketStatus: () => ({ ready: !priceError, initializationError: priceError }) },
  };
  for (const [weight, name] of [['500Medium', 'Manrope_500Medium'], ['600SemiBold', 'Manrope_600SemiBold'], ['700Bold', 'Manrope_700Bold'], ['800ExtraBold', 'Manrope_800ExtraBold']]) imports[`@expo-google-fonts/manrope/${weight}`] = { [name]: `asset-${weight}` };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/_layout.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText, {
    module, exports: module.exports, __DEV__: false,
    require(name) { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; },
  });
  const html = renderToStaticMarkup(React.createElement(module.exports.default));
  return { html, registered, iconFont };
}

test('root registers the icon font before the first font-dependent SSR markup', () => {
  const { html, registered, iconFont } = root();
  assert.equal(registered.get('ionicons'), iconFont.ionicons);
  assert.equal(registered.get('NotoSansEthiopic_500Medium'), 'ethiopic');
  assert.equal(registered.size, 6, 'all four Manrope faces remain loaded with Ionicons');
  assert.ok(html.includes('\uf100'), 'a late icon CSS load must not change empty SSR text into a glyph during hydration');
});

test('one native navigation owner persists outside account, startup and public content', () => {
  for (const options of [{}, { authError: 'Retry' }, { top: 'privacy-policy' }, { top: 'delete-account' }]) {
    assert.equal(root(options).html.match(/data-navigation-owner/g)?.length, 1);
  }
});

test('offline practice is only available with intact local data and never blocks a recovery link', () => {
  const authError = 'Cannot restore login';
  assert.match(root({ authError }).html, /Practice offline/);
  for (const issues of [{ workspaceError: 'Unread wallet' }, { priceError: 'Missing prices' }]) {
    const { html } = root({ authError, ...issues });
    assert.doesNotMatch(html, /Practice offline/);
    assert.match(html, /Try again/);
  }
  for (const top of ['auth-callback', 'reset-password']) {
    assert.doesNotMatch(root({ authError, top }).html, /Cannot restore login|Practice offline/);
  }
});
