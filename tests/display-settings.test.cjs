const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return tree && typeof tree === 'object' ? [tree, ...nodes(tree.props.children)] : [];
}
const { local } = require('./support/local.cjs');
const load = local();
const languages = load('src/lib/languages');
const onboarding = load('src/lib/onboarding');

function fixture({ platform = 'android', language = 'en', signedIn = false, needsAuth = false, canGoBack = true, privacy = 'shown', failCleanup = false } = {}) {
  const calls = [];
  const display = { loaded: true, rotation: 'auto', immersive: true, saving: false, error: '',
    async setRotation(value) { calls.push(['rotation', value]); display.rotation = value; },
    async setImmersive(value) { calls.push(['immersive', value]); display.immersive = value; },
    async retry() { calls.push(['preferences-retry']); } };
  let nativeError = '', tree, cursor;
  const state = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useRef: current => react.useState({ current })[0],
  };
  const workspace = {
    language, preferences: { goal: 'Practice trading' }, notifications: true,
    update(patch) { calls.push(['update', { ...patch }]); Object.assign(workspace, patch); },
  };
  const session = {
    demo: !signedIn, session: signedIn ? { user: { id: 'abc', email: 'test@example.test' } } : null,
    async leaveDemo() { calls.push(['leave']); },
    async signOut() { calls.push(['logout']); },
    async finishAccountDeletion(id) {
      calls.push(['cleanup', id]);
      if (failCleanup) { failCleanup = false; throw new Error('Storage unavailable'); }
    },
  };
  class AccountDeletionError extends Error {}
  const google = { path: undefined };
  react.default = react;
  const imports = {
    react, 'expo-router': { router: {
      push(path) { calls.push(['push', path]); }, replace(path) { calls.push(['replace', path]); },
      canGoBack: () => canGoBack, back: () => calls.push(['back']),
    } },
    'react-native': { Platform: { OS: platform }, Pressable: 'Pressable', View: 'View' },
    '../components/design': Object.fromEntries(['AppButton', 'AppInput', 'Icon', 'Label', 'Sheet'].map(name => [name, name])),
    '../ads/learningAds': { supportsLearningAds: true, showAdPrivacyOptions: async () => { calls.push(['adPrivacy']); return privacy; } },
    '../components/BuildIdentity': { BuildIdentity: 'BuildIdentity' },
    '../components/LanguageSelector': { LanguageSelector: 'LanguageSelector' },
    '../components/reference': { ReferenceCard: 'ReferenceCard', ReferenceScreen: 'ReferenceScreen', useReferenceColors: () => ({ blue: '#125', line: '#ddd', red: '#a00' }) },
    '../lib/onboarding': onboarding, '../lib/languages': languages,
    '../lib/session': { useSession: () => session },
    '../lib/workspace': { useWorkspace: () => workspace },
    '../lib/accountDeletion': { AccountDeletionError, async requestAccountDeletion(id) {
      calls.push(['request', id]);
      if (needsAuth) throw Object.assign(new AccountDeletionError('Sign in again'), { code: 'REAUTHENTICATION_REQUIRED' });
    } },
    '../lib/neonAuth': {
      googleAuthEnabled: true, nativeAuthReturnPath: () => google.path,
      signInWithGoogle: async destination => { calls.push(['google', destination]); },
    },
    '../lib/theme': { useTheme: () => ({ mode:'system', setMode() {} }) },
    '../lib/uiPreferences': { useUiPreferences: () => display },
    '../components/OrientationCoordinator': { useOrientationStatus: () => ({ error: nativeError }), retryOrientation() { calls.push(['native-retry']); } },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/settings.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText,
    { module, exports: module.exports, require(name) { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; } });
  const render = () => { cursor = 0; tree = module.exports.default(); };
  render();
  return { calls, display, render, workspace, google,
    sheet: () => nodes(tree).find(node => node.type === 'Sheet'),
    text: () => JSON.stringify(tree),
    submit: label => nodes(tree).findLast(node => node.type === 'AppButton' && node.props.label === label).props.onPress,
    all: () => nodes(tree),
    control: label => nodes(tree).find(node => node.props.accessibilityLabel === label),
    button: label => nodes(tree).find(node => node.type === 'AppButton' && node.props.label === label),
    nativeError(message) { nativeError = message; render(); },
  };
}

test('Settings offers the native ad privacy form in demo mode', async () => {
  const h = fixture();
  await h.button('Ad privacy options').props.onPress();
  assert.deepEqual(h.calls, [['adPrivacy']]);
});

test('Settings pushes the requested setup step without clearing completed onboarding', async () => {
  for (const [label, start] of [['Replay onboarding', 'language'], ['Onboarding questions', 'questions']]) {
    const h = fixture();
    await h.button(label).props.onPress();
    assert.deepEqual(structuredClone(h.calls), [['push', { pathname: '/onboarding', params: { start } }]]);
  }
});

test('Settings opens the public deletion instructions within the app even in demo mode', () => {
  const h = fixture();
  h.button('Account deletion instructions').props.onPress();
  assert.deepEqual(h.calls, [['push', '/delete-account']]);
  assert.equal(h.button('Delete account'), undefined);
});

test('Settings keeps the immersive status preference on iOS only', async () => {
  for (const platform of ['android', 'web', 'ios']) {
    const screen = fixture({ platform });
    assert.equal(screen.control('Always show navigation'), undefined);
    assert.equal(!!screen.control('Immersive mode'), platform === 'ios');
    assert.equal(screen.control('Auto-rotate').props.accessibilityRole, 'radio');
  }
  const h = fixture({ platform: 'ios' });
  assert.equal(h.control('Auto-rotate').props.accessibilityRole, 'radio');
  assert.equal(h.control('Auto-rotate').props.accessibilityState.checked, true);
  assert.equal(h.control('Portrait only').props.accessibilityState.checked, false);
  assert.equal(h.control('Immersive mode').props.accessibilityRole, 'switch');
  assert.equal(h.control('Immersive mode').props.accessibilityState.checked, true);
  h.control('Portrait only').props.onPress(); await Promise.resolve(); h.render();
  assert.deepEqual(h.calls[0], ['rotation', 'portrait']);
  assert.equal(h.control('Portrait only').props.accessibilityState.checked, true);
  h.control('Immersive mode').props.onPress(); await Promise.resolve(); h.render();
  assert.deepEqual(h.calls[1], ['immersive', false]);
  assert.equal(h.control('Immersive mode').props.accessibilityState.checked, false);
});

test('loading/saving disables changes and native retries do not rerun storage or onboarding', () => {
  const h = fixture({ platform: 'ios' });
  for (const patch of [{ loaded: false }, { loaded: true, saving: true }]) {
    Object.assign(h.display, patch); h.render();
    for (const label of ['Auto-rotate', 'Portrait only', 'Immersive mode']) {
      assert.equal(h.control(label).props.disabled, true);
      assert.equal(h.control(label).props.accessibilityState.disabled, true);
    }
  }
  Object.assign(h.display, { loaded: false, saving: false, error: 'Could not load display preferences.' }); h.render();
  assert.ok(h.all().some(node => node.props.accessibilityRole === 'alert'));
  h.button('Retry display preferences').props.onPress();
  h.nativeError('Rotation could not be updated.'); h.button('Retry screen rotation').props.onPress();
  assert.deepEqual(h.calls, [['preferences-retry'], ['native-retry']]);
});

test('Back uses the actual calling route, with a profile fallback only for a direct launch', () => {
  for (const canGoBack of [true, false]) {
    const h = fixture({ canGoBack });
    h.control('Back').props.onPress();
    assert.deepEqual(h.calls, [canGoBack ? ['back'] : ['replace', '/profile']]);
    assert.equal(h.all().at(-1).type, 'BuildIdentity');
  }
});

test('Profile reminders are explicitly opt-in, independent of the older notifications value, and bilingual', () => {
  const h = fixture();
  const key = 'Daily practice reminder';
  assert.equal(h.control(key).props.accessibilityRole, 'switch');
  assert.equal(h.control(key).props.accessibilityState.checked, false);
  assert.match(h.control(key).props.accessibilityHint, /Profile.*No push/);
  h.control(key).props.onPress();
  h.render();
  assert.equal(h.control(key).props.accessibilityState.checked, true);
  h.control('Language').props.onPress();
  h.render();
  h.all().find(node => node.type === 'LanguageSelector').props.onSelect('am');
  h.render();
  const reminder = h.control(onboarding.onboardingText('am', key));
  assert.match(reminder.props.accessibilityLabel, /[\u1200-\u139f]/);
  assert.equal(reminder.props.accessibilityState.checked, true);
  reminder.props.onPress();
  assert.deepEqual(h.calls, [['update', { practiceReminder: true }], ['update', { language: 'am' }], ['update', { practiceReminder: false }]]);
  assert.equal(h.workspace.notifications, true);
});

test('exit and deletion need deliberate confirmation, cancellation invalidates a stale delete tap', async () => {
  for (const signedIn of [true, false]) {
    const h = fixture({ signedIn });
    const label = signedIn ? 'Sign out' : 'Leave demo mode';
    h.button(label).props.onPress();
    h.render();
    assert.ok(h.sheet());
    h.button('Cancel').props.onPress();
    h.render();
    assert.equal(h.sheet(), undefined);
    if (signedIn) {
      h.button('Delete account').props.onPress();
      h.render();
      assert.match(h.text(), /cannot be undone/);
      const stale = h.submit('Confirm deletion');
      h.submit('Keep my account')();
      h.render();
      await stale();
    }
    assert.deepEqual(h.calls, []);
    h.button(label).props.onPress();
    h.render();
    const submit = h.submit(label);
    await Promise.all([submit(), submit()]);
    assert.deepEqual(h.calls, [[signedIn ? 'logout' : 'leave']]);
  }
});

test('retrying local cleanup after server deletion cannot submit a second deletion', async () => {
  const h = fixture({ signedIn: true, failCleanup: true });
  h.button('Delete account').props.onPress();
  h.render();
  const remove = h.submit('Confirm deletion');
  await Promise.all([remove(), remove()]);
  h.render();
  assert.equal(h.button('Keep my account'), undefined);
  assert.equal(h.button('Confirm deletion'), undefined);
  h.sheet().props.onClose();
  h.render();
  await h.submit('Finish clearing this device')();
  assert.deepEqual(h.calls, [['request', 'abc'], ['cleanup', 'abc'], ['cleanup', 'abc'], ['replace', '/onboarding']]);
});

test('cancelling Google reauthentication stays on the confirmation form and only a completed return navigates', async () => {
  const h = fixture({ signedIn: true, needsAuth: true });
  h.button('Delete account').props.onPress();
  h.render();
  await h.submit('Confirm deletion')();
  h.render();
  await h.submit('Confirm with Google')();
  h.render();
  assert.ok(h.sheet());
  assert.deepEqual(h.calls, [['request', 'abc'], ['google', '/delete-account']]);
  h.google.path = '/delete-account';
  await h.submit('Confirm with Google')();
  assert.deepEqual(h.calls.at(-1), ['replace', '/delete-account']);
});

test('rapid taps keep one privacy request in flight and report consent already in progress', async () => {
  const h = fixture({ privacy: 'busy' });
  const show = h.submit('Ad privacy options');
  await Promise.all([show(), show()]);
  h.render();
  assert.deepEqual(h.calls, [['adPrivacy']]);
  assert.match(h.text(), /current ad or consent form/);
});

test('Feedback returns to the existing Settings route without adding a duplicate to Back history', () => {
  const calls = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState: initial => [initial, () => {}], useRef: current => ({ current }),
  };
  react.default = react;
  const feedback = local({
    react, 'expo-constants': { default: {} },
    'expo-router': { router: { dismissTo: path => calls.push(path) } },
    'react-native': { Platform: { OS: 'android' }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
    '../components/design': { AppButton: 'AppButton' },
    '../components/reference': { referenceColors: {} },
    '../lib/session': { useSession: () => ({}) },
    '../lib/workspace': { useWorkspace: () => ({ language: 'en' }) },
    '../lib/theme': { fonts: {} }, '../lib/feedbackClient': {},
  })('src/app/feedback').default;
  const back = nodes(feedback()).find(item => item.type === 'AppButton' && item.props.label === 'Back to settings');
  back.props.onPress();
  assert.deepEqual(calls, ['/settings']);
});
