const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const { local } = require('./support/local.cjs');
const { learnerScope } = local({
  '@react-native-async-storage/async-storage': {},
})('src/lib/learnerStorage');

function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, {
    module, exports: module.exports, Promise, Error,
    require(name) { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; },
  }, { filename: file });
  return module.exports;
}
const names = load('src/lib/accountProfile.ts');
const registration = load('src/lib/registrationDetails.ts');
const { resolveProfileIdentity } = load('src/lib/profileIdentity.ts', { './accountProfile': names });
const member = { user: { id: 'member-a', name: '  ናትናኤል  Tesfaye  ', email: 'member@example.test' } };

test('authenticated identity uses the account name and ignores legacy or another account local names', () => {
  for (const accountId of [undefined, 'member-b', 'member-a']) {
    const identity = resolveProfileIdentity(member, { displayName: 'Another person', avatarId: 'owl', ...(accountId ? { accountId } : {}) });
    assert.equal(identity.displayName, 'ናትናኤል Tesfaye');
    assert.equal(identity.editableName, 'ናትናኤል Tesfaye');
    assert.equal(identity.email, member.user.email);
    assert.equal(identity.avatarId, accountId === 'member-a' ? 'owl' : 'trader');
  }
});

test('signed-out demo does not expose a previous signed-in account profile', () => {
  const identity = resolveProfileIdentity(null, { displayName: 'Previous account', avatarId: 'bull', accountId: 'member-a' });
  assert.equal(identity.displayName, 'Practice trader');
  assert.equal(identity.editableName, '');
  assert.equal(identity.avatarId, 'trader');
  assert.equal(identity.email, '');
  const local = resolveProfileIdentity(null, { displayName: '  Local  trader ', avatarId: 'bull' });
  assert.equal(local.displayName, 'Local trader');
  assert.equal(local.avatarId, 'bull');
});

test('invalid or missing account names use a safe member fallback without leaking email or local aliases', () => {
  for (const name of [undefined, '', 'Name\nInjected']) {
    const identity = resolveProfileIdentity({ user: { id: 'member-a', name, email: 'private@example.test' } }, { displayName: 'Another person', avatarId: 'owl', accountId: 'member-a' });
    assert.equal(identity.displayName, 'PipWise member');
    assert.equal(identity.editableName, '');
  }
});

test('workspace accepts legacy profiles and validates account ownership without clearing wallet or progress', () => {
  const wallet = { cash: 4321, positions: [], history: [] };
  const { parseWorkspaceData } = load('src/lib/workspace.tsx', {
    react: { createContext: () => ({}) }, '@react-native-async-storage/async-storage': {},
    './simulator': { initialWallet: { cash: 10000, positions: [], history: [] } },
    './persistence': {}, './languages': { isLanguage: () => true }, './translations': {}, './startupTasks': {},
    './demoMarket': {}, './demoMarketProvider': {}, './learnerStorage': {},
    './market': load('src/lib/market.ts'),
    './walletPersistence': local()('src/lib/walletPersistence'),
  });
  const saved = { wallet, completed: ['saved-lesson'], profile: { displayName: 'Local trader', avatarId: 'owl' } };
  const legacy = parseWorkspaceData(JSON.stringify(saved));
  assert.equal(legacy.wallet.cash, 4321);
  assert.equal(legacy.practiceReminder, undefined);
  assert.equal(parseWorkspaceData(JSON.stringify({ ...saved, notifications: true })).practiceReminder, undefined);
  assert.equal(parseWorkspaceData(JSON.stringify({ ...saved, practiceReminder: true })).practiceReminder, true);
  assert.throws(() => parseWorkspaceData(JSON.stringify({ ...saved, practiceReminder: 'yes' })), /reminder preference/);
  assert.throws(() => parseWorkspaceData(JSON.stringify({ ...saved, completedReplay: 1 })), /replay milestone/);
  assert.equal(parseWorkspaceData(JSON.stringify({ ...saved, lastSymbol: 'XAU/USD' })).lastSymbol, 'XAU/USD');
  assert.throws(() => parseWorkspaceData(JSON.stringify({ ...saved, lastSymbol: 'unknown' })), /Invalid saved market/);
  assert.equal(legacy.completed[0], 'saved-lesson');
  assert.equal(legacy.profile.accountId, undefined);
  assert.equal(parseWorkspaceData(JSON.stringify({ ...saved, profile: { ...saved.profile, accountId: member.user.id } })).profile.accountId, member.user.id);
  for (const accountId of ['', null, 42, 'x'.repeat(257), 'member\nInjected']) {
    assert.throws(() => parseWorkspaceData(JSON.stringify({ ...saved, profile: { ...saved.profile, accountId } })), /Invalid saved profile/);
  }
});

function profileHarness(language = 'en', dark = false) {
  const referenceColors = { bg: '#F4F8F5', white: '#FFFFFF', ink: '#202622', muted: '#62695F', line: '#E1E6DE', green: '#006B50', red: '#B33F48', selection: '#E2F5EB' };
  const colors = dark ? { bg: '#0D1011', white: '#161A1B', ink: '#F4F3EF', muted: '#A3AAA7', line: '#2A3032', green: '#72E8B5', red: '#FF9DA5', selection: '#1C3026' } : referenceColors;
  const slots = [];
  let cursor = 0;
  const writes = [];
  const requests = [];
  const deadlines = [];
  const detailWrites = [];
  const photoWrites = [];
  const photos = new Map();
  const picks = [];
  let pickPhoto = async () => null;
  const routes = [];
  let details = { countryCode: 'ET', phoneNumber: '+251912345678' };
  let loadDetails = async () => details;
  let saveDetails = async value => value;
  let session = member;
  let save = async name => ({ user: { id: member.user.id, name, email: member.user.email } });
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(value) { const index = cursor++; if (!(index in slots)) slots[index] = { current: value }; return slots[index]; },
    useMemo: fn => fn(),
    useEffect(callback, dependencies) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || dependencies.some((value, position) => !Object.is(previous.dependencies[position], value))) {
        previous?.cleanup?.();
        slots[index] = { dependencies, cleanup: callback() };
      }
    },
  };
  react.default = react;
  const workspace = {
    wallet: { cash: 10000, positions: [], history: [] }, completed: [],
    profile: { displayName: 'Previous account name', avatarId: 'owl', accountId: 'member-b' },
    preferences: { experience: 'Beginner', markets: ['Forex', 'Gold'], goal: 'Build confidence' }, language, t: value => value,
    update: patch => writes.push(patch), storageError: '',
  };
  const api = load('src/app/(tabs)/profile.tsx', {
    react,
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-router': { router: { push: route => routes.push(route) } },
    'react-native': { Image: 'Image', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: value => value, absoluteFill: {} }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) },
    'react-native-svg': { __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect', Stop: 'Stop', Path: 'Path', Circle: 'Circle' },
    '../../components/PracticeReminder': { PracticeReminder: 'PracticeReminder' },
    '../../lib/useReducedMotion': { useReducedMotion: () => true },
    '../../components/AvatarPortrait': { AvatarPortrait: 'AvatarPortrait' },
    '../../components/RegistrationFields': { RegistrationFields: 'RegistrationFields' },
    '../../components/ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars' },
    '../../components/design': { AppButton: 'AppButton', AppInput: 'AppInput', Icon: 'Icon', Label: 'Label', Sheet: 'Sheet' },
    '../../components/reference': { referenceColors, useReferenceColors: () => colors },
    '../../lib/chartUploads': { pickChartUpload: options => { picks.push({ ...options }); return pickPhoto(options); } },
    '../../lib/learnerStorage': {
      learnerScope,
      readLearnerData: async (owner, key) => photos.get(owner + ':' + key) ?? null,
      saveLearnerData: async (owner, key, uri) => {
        photoWrites.push({ owner, key, uri });
        photos.set(owner + ':' + key, uri);
      },
    },
    '../../lib/tradeLabels': { positionSize: item => String(item.quantity) },
    '../../lib/lessons': { lessons: [] },
    '../../lib/accountProfile': names,
    '../../lib/accountDetails': { getAccountDetails: () => loadDetails(), syncPendingRegistrationDetails: async () => {}, saveAccountDetails: async value => { detailWrites.push(value); return saveDetails(value); } },
    '../../lib/registrationDetails': registration,
    '../../lib/demoMarketProvider': { useDemoMarket: () => ({ quotes: {}, ready: true }) },
    '../../lib/languages': { languageInfo: value => ({ nativeName: value === 'am' ? 'አማርኛ' : 'English' }) },
    '../../lib/navigation': load('src/lib/navigation.ts'),
    '../../lib/responsiveLayout': load('src/lib/responsiveLayout.ts'),
    '../../lib/market': { money: value => `$${value}` },
    '../../lib/neonAuth': { updateDisplayName: async name => { requests.push(name); return save(name); } },
    '../../lib/profileIdentity': { resolveProfileIdentity },
    '../../lib/session': { useSession: () => ({ session, demo: false, accountDetailsError: '', retryAccountDetails: async () => {} }) },
    '../../lib/startupTasks': { withStartupTimeout: (promise, _message, timeoutMs) => { deadlines.push(timeoutMs); return promise; } },
    '../../lib/simulator': { initialWallet: { cash: 10000 }, summary: () => ({ equity: 10000 }), pnl: () => 0 },
    '../../lib/theme': { fonts: {}, ThemeSurface: ({ children }) => children },
    '../../lib/workspace': { useWorkspace: () => workspace },
  });
  function expand(value) {
    if (Array.isArray(value)) return value.map(expand);
    if (!value || typeof value !== 'object') return value;
    if (typeof value.type === 'function') return expand(value.type(value.props));
    return { ...value, props: { ...value.props, children: expand(value.props.children) } };
  }
  const render = () => { cursor = 0; return expand(api.default()); };
  return { render, workspace, routes, requests, writes, deadlines, detailWrites, photoWrites, photos, picks, setPicker: next => { pickPhoto = next; }, setLoadDetails: next => { loadDetails = next; }, setSaveDetails: next => { saveDetails = next; }, setDetails: next => { details = next; }, setSave: next => { save = next; }, setSession: next => { session = next; } };
}
function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const result = find(child, predicate); if (result) return result; } return null; }
  if (!tree || typeof tree !== 'object') return null;
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
function texts(tree) {
  if (Array.isArray(tree)) return tree.map(texts).join(' ');
  if (typeof tree === 'string') return tree;
  return tree && typeof tree === 'object' ? texts(tree.props?.children) : '';
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('scrolling Profile changes status icon contrast while preserving the full floating dock clearance', () => {
  const { tabBarClearance } = load('src/lib/navigation.ts');
  for (const language of ['en', 'am']) {
    const h = profileHarness(language);
    const content = () => find(h.render(), node => node.type === 'ScrollView' && node.props.onScroll).props;
    const status = () => find(h.render(), node => node.type === 'ScreenSystemBars').props;
    const dock = tabBarClearance(0);
    assert.equal(content().style.marginBottom, dock);
    assert.equal(status().style, 'light');
    content().onScroll({ nativeEvent: { contentOffset: { y: 260 } } });
    assert.equal(status().style, 'dark');
    assert.equal(content().style.marginBottom, dock);
    const label = language === 'am' ? 'ወደ መገለጫው መጀመሪያ ይመለሱ' : 'Scroll profile to top';
    const up = () => find(h.render(), node => node.props.accessibilityLabel === label);
    assert.ok(up().props.style({ pressed: false }).bottom > dock);
    content().onScroll({ nativeEvent: { contentOffset: { y: 0 } } });
    assert.equal(status().style, 'light');
    assert.equal(content().style.marginBottom, dock);
    assert.equal(up(), null);
  }
});

test('Profile keeps light icons on dark surfaces and preserves contrast in the statistics selector', () => {
  const h = profileHarness('en', true);
  const tree = h.render();
  const card = find(tree, n => n.type === 'View' && n.props.onLayout && n.props.style?.overflow === 'hidden');
  assert.equal(card.props.style.backgroundColor, '#161A1B');
  assert.equal(find(tree, n => n.type === 'LinearGradient').props.id, 'profileForest');
  const page = number => find(h.render(), n => n.props.accessibilityLabel === 'Profile statistics page ' + number);
  const labelColor = number => find(page(number), n => n.type === 'Label').props.color;
  assert.equal(labelColor(1), 'white');
  assert.equal(labelColor(2), '#F4F3EF');
  page(2).props.onPress();
  assert.equal(page(2).props.accessibilityState.selected, true);
  assert.equal(labelColor(1), '#F4F3EF');
  assert.equal(page(2).props.style({ pressed: false }).backgroundColor, '#006B50');
  find(tree, n => n.type === 'ScrollView' && n.props.onScroll).props.onScroll({ nativeEvent: { contentOffset: { y: 300 } } });
  const bars = find(h.render(), n => n.type === 'ScreenSystemBars').props;
  assert.equal(bars.style, 'light');
  assert.equal(bars.navigationStyle, 'light');
});

test('Photos and Files preview locally, then save, replace and remove only the current learner’s photo', async () => {
  const h = profileHarness();
  const key = 'profile-photo.v1';
  const owner = learnerScope(member.user.id);
  const otherKey = learnerScope('member-b') + ':' + key;
  const sample = 'data:image/jpeg;base64,';
  h.photos.set(otherKey, sample + 'AAAA');
  const control = name => find(h.render(), n => n.props.label === name || n.props.accessibilityLabel === name);
  const press = name => {
    const node = control(name);
    assert.ok(node, name);
    assert.ok(!node.props.disabled, name);
    node.props.onPress();
  };
  h.render();
  await flush();
  assert.equal(control('Your profile photo'), null);
  for (const [source, uri] of [['Photos', sample + 'AQID'], ['Files', sample + 'BAUG']]) {
    press('Edit profile information');
    press(source === 'Photos' ? 'Choose profile photo' : 'Replace profile photo');
    h.setPicker(async () => ({ uri }));
    press(source);
    await flush();
    assert.equal(control('Profile photo preview').props.source.uri, uri);
    assert.notEqual(h.photos.get(owner + ':' + key), uri);
    press('Save profile');
    await flush();
    assert.equal(control('Your profile photo').props.source.uri, uri);
    assert.deepEqual(h.photoWrites.at(-1), { owner, key, uri });
  }
  press('Edit profile information');
  press('Remove profile photo');
  press('Save profile');
  await flush();
  assert.equal(control('Your profile photo'), null);
  assert.equal(h.photoWrites.length, 3);
  assert.deepEqual(h.photoWrites.at(-1), { owner, key, uri: '' });
  assert.equal(h.photos.get(otherKey), sample + 'AAAA');
  assert.deepEqual(h.picks, [{ source: 'photos', profile: true }, { source: 'files', profile: true }]);
  assert.doesNotMatch(JSON.stringify([h.writes, h.requests, h.detailWrites]), /data:image/);
});

test('closing profile edit ignores a late picker response without changing the demo photo', async () => {
  const h = profileHarness();
  h.setSession(null);
  const initial = 'data:image/jpeg;base64,AAAB';
  h.photos.set(learnerScope() + ':profile-photo.v1', initial);
  const pending = Promise.withResolvers();
  h.setPicker(() => pending.promise);
  h.render();
  await flush();
  const control = name => find(h.render(), n => n.props.label === name || n.props.accessibilityLabel === name);
  assert.equal(control('Your profile photo').props.source.uri, initial);
  control('Edit profile information').props.onPress();
  control('Replace profile photo').props.onPress();
  control('Files').props.onPress();
  find(h.render(), n => n.props.title === 'Edit your profile').props.onClose();
  pending.resolve({ uri: 'data:image/jpeg;base64,BAUG' });
  await flush();
  control('Edit profile information').props.onPress();
  assert.equal(control('Profile photo preview').props.source.uri, initial);
  assert.deepEqual(h.photoWrites, []);
});

test('profile editor keeps a failed remote update open and never reports local-only success', async () => {
  const h = profileHarness();
  let reject;
  h.setSave(() => new Promise((_resolve, fail) => { reject = fail; }));
  let tree = h.render();
  await flush(); tree = h.render();
  assert.ok(texts(tree).includes('member@example.test'));
  assert.ok(texts(tree).includes('Build confidence'));
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppInput' && item.props.label === 'Full name').props.onChangeText('  New  Name ');
  tree = h.render();
  const save = find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile');
  save.props.onPress();
  save.props.onPress();
  tree = h.render();
  assert.deepEqual(h.requests, ['New Name']);
  assert.deepEqual(h.deadlines, [25000], 'UI wait must allow both bounded 10-second SDK requests to settle first');
  assert.equal(find(tree, item => item.type === 'AppInput').props.editable, false);
  assert.equal(h.writes.length, 0);
  reject(new Error('Could not update your account. Try again.'));
  await flush();
  tree = h.render();
  assert.equal(find(tree, item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, true);
  assert.ok(texts(tree).includes('Could not update your account. Try again.'));
  assert.equal(h.writes.length, 0);
});

test('profile editor commits account-owned local avatar only after canonical remote success', async () => {
  const h = profileHarness();
  h.setSave(async () => ({ user: { id: member.user.id, name: 'Canonical Name', email: member.user.email } }));
  let tree = h.render();
  await flush(); tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppInput').props.onChangeText('New Name');
  find(tree, item => item.props.accessibilityLabel === 'bull avatar').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].profile.displayName, 'Canonical Name');
  assert.equal(h.writes[0].profile.accountId, member.user.id);
  assert.equal(h.writes[0].profile.avatarId, 'bull');
  assert.equal(find(h.render(), item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, false);
});

test('changing accounts while the editor is open cannot submit the previous account draft', async () => {
  const h = profileHarness();
  let tree = h.render();
  await flush(); tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  h.setSession({ user: { id: 'member-b', name: 'Other account', email: 'other@example.test' } });
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  assert.equal(h.requests.length, 0);
  assert.equal(h.writes.length, 0);
  assert.ok(texts(h.render()).includes('Your account changed. Reopen the profile editor to continue.'));
});

test('a contact-storage outage preserves name editing without overwriting unknown country or phone', async () => {
  const h = profileHarness();
  h.setLoadDetails(async () => { throw new Error('Account profile storage is unavailable.'); });
  h.render(); await flush();
  let tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  assert.equal(find(tree, item => item.type === 'RegistrationFields').props.disabled, true);
  assert.match(texts(tree), /saved country and phone will be preserved/);
  find(tree, item => item.type === 'AppInput' && item.props.label === 'Full name').props.onChangeText('Updated member');
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  assert.deepEqual(h.requests, ['Updated member']);
  assert.equal(h.detailWrites.length, 0);
  assert.equal(h.writes.length, 1);
  assert.equal(find(h.render(), item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, false);
});

test('an account with no saved contacts can update its name and avatar without being forced to add a country', async () => {
  const h = profileHarness();
  h.setDetails(null);
  h.render(); await flush();
  let tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppInput' && item.props.label === 'Full name').props.onChangeText('Updated member');
  find(tree, item => item.props.accessibilityLabel === 'bull avatar').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  assert.deepEqual(h.requests, ['Updated member']);
  assert.equal(h.detailWrites.length, 0);
  assert.equal(h.writes[0].profile.avatarId, 'bull');
  assert.equal(find(h.render(), item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, false);
});

test('an untouched contact form does not rewrite existing country or phone during a name change', async () => {
  const h = profileHarness();
  h.setSaveDetails(async () => { throw new Error('Contact service unavailable'); });
  h.render(); await flush();
  let tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppInput' && item.props.label === 'Full name').props.onChangeText('Updated member');
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  assert.equal(h.detailWrites.length, 0);
  assert.equal(h.writes.length, 1);
  assert.equal(find(h.render(), item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, false);
});

test('a partial profile save explains the saved name and leaves unsaved contact changes available to retry', async () => {
  const h = profileHarness();
  h.setSaveDetails(async () => { throw new Error('Please try again.'); });
  h.render(); await flush();
  let tree = h.render();
  find(tree, item => item.props.accessibilityLabel === 'Edit profile information').props.onPress();
  tree = h.render();
  find(tree, item => item.type === 'AppInput' && item.props.label === 'Full name').props.onChangeText('Updated member');
  const fields = find(tree, item => item.type === 'RegistrationFields');
  fields.props.onCountryChange('US'); fields.props.onPhoneChange('');
  tree = h.render();
  find(tree, item => item.type === 'AppButton' && item.props.label === 'Save profile').props.onPress();
  await flush();
  tree = h.render();
  assert.match(texts(tree), /Your name was saved, but some details could not be saved/);
  assert.equal(find(tree, item => item.type === 'Sheet' && item.props.title === 'Edit your profile').props.visible, true);
  assert.equal(find(tree, item => item.type === 'RegistrationFields').props.countryCode, 'US');
  assert.equal(h.writes.length, 0, 'avatar changes remain uncommitted until both remote saves succeed');
});

test('a delayed contact response from a previous account cannot expose its phone after switching accounts', async () => {
  const h = profileHarness();
  let release;
  let reads = 0;
  h.setLoadDetails(() => ++reads === 1 ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ countryCode: 'US', phoneNumber: null }));
  h.render(); await flush();
  h.setSession({ user: { id: 'member-b', name: 'Other member', email: 'other@example.test' } });
  h.render(); await flush();
  release({ countryCode: 'ET', phoneNumber: '+251912345678' });
  await flush();
  const tree = h.render();
  assert.match(texts(tree), /United States/);
  assert.doesNotMatch(texts(tree), /\+251912345678/);
});

test('profile closed and winning trade links request the matching portfolio view', () => {
  const h = profileHarness();
  h.workspace.wallet.history = [{ id: '1', direction: 'buy', quantity: 10, symbol: 'EUR/USD', pnl: 2 }];
  const press = label => find(h.render(), n => n.props.accessibilityLabel === label).props.onPress();
  press('Closed trades');
  press('View EUR/USD buy trade');
  press('View portfolio and performance');
  press('Winning trades 1');
  assert.deepEqual(h.routes.map(r => r.params.view), ['history', 'history', 'winners']);
  assert.ok(h.routes.every(r => r.pathname === '/portfolio'));
});

test('profile has no offers, membership controls or purchase links', () => {
  const h = profileHarness();
  const tree = h.render();
  assert.equal(find(tree, n => n.props.accessibilityLabel === 'Explore Pro'), null);
  assert.equal(find(tree, n => /membership|purchase|subscribe/i.test(n.props.accessibilityLabel)), null);
  assert.doesNotMatch(texts(tree), /membership|purchase|subscribe/i);
  assert.ok(find(tree, n => n.props.accessibilityLabel === 'Profile settings'));
});

test('the bilingual Pro preview opens without changing the learner or starting a purchase', () => {
  for (const language of ['en', 'am']) {
    const h = profileHarness(language);
    const label = language === 'am' ? 'የPipWise Pro ቅድመ እይታ' : 'Preview PipWise Pro';
    find(h.render(), item => item.props.accessibilityLabel === label).props.onPress();
    assert.deepEqual(h.routes, ['/pro']);
    assert.deepEqual(h.writes, []);
  }
});

test('Amharic profile keeps identity, a reachable edit form and opt-in only reminder', () => {
  const h = profileHarness('am');
  let tree = h.render();
  assert.match(texts(tree), /አማርኛ/);
  assert.match(texts(tree), /member@example.test/);
  assert.equal(find(tree, n => n.type === 'PracticeReminder'), null);
  assert.equal(find(tree, n => n.props.accessibilityLabel === 'ወደ መገለጫው መጀመሪያ ይመለሱ'), null);
  find(tree, n => n.props.accessibilityLabel === 'የመገለጫ መረጃን ያስተካክሉ').props.onPress();
  h.workspace.practiceReminder = true;
  tree = h.render();
  assert.ok(find(tree, n => n.type === 'PracticeReminder'));
  assert.equal(find(tree, n => n.props.title === 'መገለጫዎን ያስተካክሉ').props.visible, true);
  assert.ok(find(tree, n => n.props.label === 'መገለጫዬን አስቀምጥ'));
});
