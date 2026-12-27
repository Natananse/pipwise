const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

// Keep the real setup route, step transitions, and translation catalogue. Each
// new mount gets fresh hooks and only the previously persisted draft.
function wizard(disk) {
  const slots = [];
  let cursor, back, blur, tree;
  const react = {
    createElement(type, props, ...children) {
      if (typeof type === 'function' && type.name === 'OnboardingWizard') return type(props);
      return { type, props: props || {}, children };
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = value; }];
    },
    useRef: current => react.useState({ current })[0],
    useCallback: fn => fn,
    useEffect: () => {},
  };
  react.default = react;
  const Screen = local({
    react,
    'react-native': {
      Platform: { OS: 'android' }, StyleSheet: { create: x => x },
      useWindowDimensions: () => ({ width: 320, height: 640, fontScale: 1.4 }),
      BackHandler: { addEventListener(_event, fn) { back = fn; return { remove: () => { back = undefined; } }; } },
    },
    'expo-router': {
      useLocalSearchParams: () => ({ start: disk.start }),
      useFocusEffect(fn) { blur?.(); blur = fn(); },
      router: {
        dismissTo(route) { disk.destination = route; },
        setParams({ start }) { disk.start = start; },
      },
    },
    'react-native-safe-area-context': {},
    '../components/AppLogo': {}, '../components/ScreenSystemBars': {},
    '../components/LanguageSelector': { LanguageSelector: 'languages' },
    '../components/design': {}, '../lib/theme': { fonts: {} },
    '../lib/haptics': { lightHaptic() {} }, '../lib/useReducedMotion': { useReducedMotion: () => true },
    '../lib/session': { useSession: () => ({
      onboarded: !!disk.onboarded, demo: !!disk.demo, onboardingPreviewActive: !!disk.preview,
      finishOnboarding: async () => { disk.finished = true; }, leaveDemo: async () => { disk.demo = false; },
    }) },
    '../lib/workspace': {
      CURRENT_ONBOARDING_VERSION: 1,
      useWorkspace: () => ({
        loaded: true, language: 'en', preferences: disk.preferences ?? { experience: '', markets: [], goal: '' },
        onboardingVersion: disk.onboardingVersion ?? 0,
        onboardingDraft: disk.draft,
        async persistOnboardingDraft(preferences, language, step) {
          if (disk.fail) throw Error('Disk full');
          disk.draft = structuredClone({ preferences, language, step });
        },
        async persistOnboarding(preferences, language) {
          if (disk.fail) throw Error('Disk full');
          disk.saved = structuredClone({ preferences, language });
          disk.draft = null;
        },
      }),
    },
  })('src/app/onboarding').default;
  const render = () => { cursor = 0; tree = Screen(); };
  function nodes(element) {
    if (Array.isArray(element)) return element.flatMap(nodes);
    if (!element?.props) return [];
    return [element, ...element.children.flatMap(nodes)];
  }
  const find = predicate => {
    const item = nodes(tree).find(predicate);
    assert.ok(item, String(predicate));
    return item.props;
  };
  const button = label => find(item => item.props.accessibilityLabel === label);
  const choice = title => find(item => item.props.title === title);
  const flush = async () => { await new Promise(resolve => setImmediate(resolve)); render(); };
  render();
  return {
    flush, button, choice,
    back: () => back(),
    selectLanguage: language => find(item => item.type === 'languages').onSelect(language),
    text: () => JSON.stringify(tree),
    async press(label) { button(label).onPress(); await flush(); },
  };
}

function completedDemo(start) {
  return {
    onboarded: true, demo: true, onboardingVersion: 1, start,
    preferences: { experience: 'Intermediate', markets: ['Forex'], goal: 'Practice trading' },
  };
}

test('Replay starts with language and Android Back discards only pending changes and returns to Settings', async () => {
  const disk = completedDemo('language');
  const h = wizard(disk);
  assert.doesNotMatch(h.text(), /saved as you go/);
  await h.press('Continue to questions');
  assert.equal(h.choice('Intermediate').selected, true);
  h.choice('Experienced').onPress();
  await h.flush();
  assert.equal(h.back(), true);
  await h.flush();
  h.selectLanguage('am');
  await h.flush();
  assert.match(h.text(), /እንኳን ወደ PipWise/);
  assert.equal(h.back(), true);
  await h.flush();
  assert.deepEqual(disk, { ...completedDemo('language'), destination: '/settings' });
});

test('Questions starts at question one, where the visible Back button returns to Settings', async () => {
  const disk = completedDemo('questions');
  const h = wizard(disk);
  assert.equal(h.choice('Intermediate').selected, true);
  await h.press('Back');
  assert.deepEqual(disk, { ...completedDemo('questions'), destination: '/settings' });
});

test('both Settings entries keep demo active and return after the edited answers save successfully', async () => {
  for (const start of ['language', 'questions']) {
    const disk = completedDemo(start);
    const h = wizard(disk);
    if (start === 'language') await h.press('Continue to questions');
    h.choice('Experienced').onPress();
    await h.flush();
    await h.press('Continue');
    assert.equal(h.choice('Forex').selected, true);
    await h.press('Continue');
    assert.equal(h.choice('Practice trading').selected, true);
    assert.deepEqual(disk, completedDemo(start));
    disk.fail = true;
    await h.press('Save & continue');
    assert.match(h.text(), /Could not save your setup/);
    assert.equal(disk.destination, undefined);
    disk.fail = false;
    await h.press('Save & continue');
    assert.deepEqual(disk.saved, { language: 'en', preferences: { ...disk.preferences, experience: 'Experienced' } });
    assert.equal(disk.destination, '/settings');
    assert.equal(disk.demo, true);
    assert.equal(disk.finished, undefined);
  }
});

test('interrupted setup after answers persist still resumes at final confirmation and preserves demo', async () => {
  const disk = { ...completedDemo(), onboarded: false };
  const h = wizard(disk);
  assert.equal(h.choice('Practice trading').selected, true);
  await h.press('Save & continue');
  assert.equal(disk.finished, true);
  assert.equal(disk.demo, true);
  assert.equal(disk.destination, undefined);
});

test('development preview still runs the full entry flow including sign-in after setup', async () => {
  const disk = { ...completedDemo(), preview: true };
  const h = wizard(disk);
  await h.press('Continue to questions');
  await h.press('Continue');
  await h.press('Continue');
  await h.press('Save & continue');
  assert.equal(disk.finished, true);
  assert.equal(disk.demo, false);
  assert.equal(disk.destination, undefined);
});

test('a restart before Continue restores the chosen language, response and rapid market selections', async () => {
  const disk = {};
  let h = wizard(disk);
  assert.match(h.text(), /without risking real money/);
  h.selectLanguage('am');
  await h.flush();
  h = wizard(disk);
  assert.match(h.text(), /እንኳን ወደ PipWise/);
  assert.equal(h.back(), false);
  h.selectLanguage('en');
  await h.flush();
  await h.press('Continue to questions');
  assert.equal(h.button('Continue').disabled, true);
  h.choice('Intermediate').onPress();
  await h.flush();
  h = wizard(disk);
  assert.equal(h.choice('Intermediate').selected, true);
  await h.press('Continue');
  h.choice('Forex').onPress();
  h.choice('Gold and Silver').onPress();
  await h.flush();
  h = wizard(disk);
  for (const key of ['Forex', 'Gold and Silver']) assert.equal(h.choice(key).selected, true);
  assert.equal(h.back(), true);
  await h.flush();
  assert.equal(disk.draft.step, 1);
  await h.press('Continue');
  await h.press('Continue');
  h.choice('Practice trading').onPress();
  await h.flush();
  h = wizard(disk);
  assert.equal(h.choice('Practice trading').selected, true);
  await h.press('Save & continue');
  assert.deepEqual(disk.saved, {
    language: 'en', preferences: { experience: 'Intermediate', markets: ['Forex', 'Gold and Silver'], goal: 'Practice trading' },
  });
  assert.equal(disk.finished, true);
  assert.equal(disk.draft, null);
});

test('unsupported draft markets cannot loop forever, and a failed save can be retried in place', async () => {
  const disk = { draft: { language: 'en', preferences: { experience: 'Experienced', markets: ['Retired'], goal: 'Practice trading' }, step: 2 }, fail: true };
  const h = wizard(disk);
  assert.equal(h.button('Continue').disabled, true);
  h.choice('Cryptocurrency').onPress();
  await h.flush();
  assert.match(h.text(), /Could not save your setup/);
  assert.deepEqual(disk.draft.preferences.markets, ['Retired']);
  assert.equal(h.choice('Cryptocurrency').selected, true);
  disk.fail = false;
  await h.press('Continue');
  await h.press('Save & continue');
  assert.deepEqual(disk.saved.preferences.markets, ['Cryptocurrency']);
  assert.equal(disk.finished, true);
});
