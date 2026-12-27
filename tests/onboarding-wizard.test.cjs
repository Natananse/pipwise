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
    'expo-router': { useLocalSearchParams: () => ({}), useFocusEffect(fn) { blur?.(); blur = fn(); } },
    'react-native-safe-area-context': {},
    '../components/AppLogo': {}, '../components/ScreenSystemBars': {},
    '../components/LanguageSelector': { LanguageSelector: 'languages' },
    '../components/design': {}, '../lib/theme': { fonts: {} },
    '../lib/haptics': { lightHaptic() {} }, '../lib/useReducedMotion': { useReducedMotion: () => true },
    '../lib/session': { useSession: () => ({
      finishOnboarding: async () => { disk.finished = true; }, leaveDemo: async () => {},
    }) },
    '../lib/workspace': {
      CURRENT_ONBOARDING_VERSION: 1,
      useWorkspace: () => ({
        loaded: true, language: 'en', preferences: { experience: '', markets: [], goal: '' },
        onboardingDraft: disk.draft,
        async persistOnboardingDraft(preferences, language, step) {
          if (disk.fail) throw Error('Disk full');
          disk.draft = structuredClone({ preferences, language, step });
        },
        async persistOnboarding(preferences, language) {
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
