const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, { ...globals, module, exports: module.exports, require(name) {
    assert.ok(name in imports, `Unexpected import ${name}`); return imports[name];
  } });
  return module.exports;
}
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node && typeof node === 'object' ? [node, ...nodes(node.props.children)] : [];
}

function fixture(platform = 'android') {
  const root = androidOwner(platform);
  const records = new Map(), listeners = new Set(), backgrounds = [];
  let current, effects, visited, dirty, tree;
  let focused = true, immersive = true, startup = false, modal = false;
  let snapshot = { active: true, enabled: true, hidden: true, fullScreen: false, blocked: false };
  const react = {
    Fragment: Symbol('Fragment'), createElement(type, props, ...children) { return { type, props: { ...props, children } }; },
    useEffect(callback, deps) {
      const record = current, index = record.cursor++, previous = record.slots[index];
      if (!previous || deps.some((dep, i) => dep !== previous.deps[i])) effects.push(() => {
        previous?.cleanup?.(); record.slots[index] = { deps, cleanup: callback() };
      });
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      const record = current, index = record.cursor++;
      if (!record.slots[index]) record.slots[index] = { cleanup: subscribe(() => { dirty = true; }) };
      return getSnapshot();
    },
  };
  react.default = react;
  const bars = load('src/components/ScreenSystemBars.tsx', {
    react, 'expo-router': { useIsFocused: () => focused },
    'expo-status-bar': { StatusBar: 'StatusBar' }, 'expo-navigation-bar': { NavigationBar: 'NavigationBar' },
    'expo-system-ui': { setBackgroundColorAsync: async color => backgrounds.push(color) }, 'react-native': { Platform: { OS: platform } },
    '../lib/systemBarOverrides': load('src/lib/systemBarOverrides.ts'),
    '../lib/tradeChrome': { tradeChrome: { subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback); }, getSnapshot: () => snapshot, getServerSnapshot: () => snapshot } },
  });
  function expand(node, path) {
    if (Array.isArray(node)) return node.map((child, index) => expand(child, `${path}.${index}`));
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      const key = `${path}:${node.type.name}`;
      if (!records.has(key)) records.set(key, { slots: [], cursor: 0 });
      const record = records.get(key), previous = current;
      current = record; current.cursor = 0; visited.add(key);
      const result = node.type(node.props); current = previous;
      return expand(result, `${key}.view`);
    }
    return { ...node, props: { ...node.props, children: expand(node.props.children, `${path}.children`) } };
  }
  function render() {
    for (let attempt = 0; attempt < 10; attempt++) {
      effects = []; visited = new Set(); dirty = false;
      tree = expand([
        root.owner,
        react.createElement(bars.ScreenSystemBars, { style: 'dark', navigationStyle: 'dark', backgroundColor: '#F7F5EF', immersive }),
        startup && react.createElement(bars.StartupSystemBars, {}),
        modal && react.createElement(bars.ModalSystemBars, {}),
      ], 'root');
      for (const [key, record] of records) if (!visited.has(key)) {
        record.slots.forEach(slot => slot?.cleanup?.()); records.delete(key);
      }
      effects.forEach(effect => effect());
      if (!dirty) return;
    }
    assert.fail('System bar ownership did not settle');
  }
  render();
  return {
    backgrounds,
    statuses: () => nodes(tree).filter(node => node.type === 'StatusBar'),
    navigation: () => nodes(tree).filter(node => node.type === 'NavigationBar'),
    chrome(patch) { snapshot = { ...snapshot, ...patch }; listeners.forEach(listener => listener()); render(); },
    focus(next) { focused = next; render(); }, immersive(next) { immersive = next; render(); },
    startup(next) { startup = next; render(); }, modal(next) { modal = next; render(); },
    unmount() { root.unmount(); records.forEach(record => record.slots.forEach(slot => slot?.cleanup?.())); records.clear(); },
    get chromeListeners() { return listeners.size; },
  };
}

function assertAndroidPolicy(h) {
  const entries = h.navigation();
  assert.deepEqual(entries.filter(e => e.props.hidden !== undefined).map(e => e.props.hidden), [true],
    'only the permanent root sets visibility in the merged Expo stack');
  assert.ok(h.statuses().every(e => e.props.hidden === false));
}

test('Android hides only system navigation, independently of Trade focus, idle, fullscreen and old preferences', () => {
  const h = fixture('android');
  assert.equal(h.chromeListeners, 0);
  for (const patch of [{}, { blocked: true }, { blocked: false, enabled: false }, { active: false },
    { active: true, enabled: true, fullScreen: true }, { fullScreen: false, hidden: false }, { hidden: true }]) {
    h.chrome(patch);
    assert.equal(h.statuses()[0].props.hidden, false);
    assertAndroidPolicy(h);
  }
  h.immersive(false);
  assert.equal(h.statuses()[0].props.hidden, false);
  assertAndroidPolicy(h);
});

test('iOS retains its own opt-in Trade status behavior and never gets an Android controller', () => {
  const h = fixture('ios');
  assert.equal(h.navigation().length, 0);
  assert.equal(h.chromeListeners, 1);
  assert.equal(h.statuses()[0].props.hidden, true);
  h.chrome({ blocked: true });
  assert.equal(h.statuses()[0].props.hidden, false);
  h.chrome({ blocked: false, enabled: false }); assert.equal(h.statuses()[0].props.hidden, false);
  h.chrome({ enabled: true, active: false }); assert.equal(h.statuses()[0].props.hidden, false);
  h.chrome({ active: true, hidden: false }); assert.equal(h.statuses()[0].props.hidden, false);
  h.chrome({ hidden: true }); assert.equal(h.statuses()[0].props.hidden, true);
  h.immersive(false);
  assert.equal(h.statuses()[0].props.hidden, false, 'Another route ignores stale Trade chrome');
  assert.equal(h.chromeListeners, 0);
  assert.equal(h.navigation().length, 0);
});

test('startup, sheets and their dismissal preserve independent Android bar visibility', () => {
  const h = fixture();
  h.startup(true);
  assert.equal(h.statuses().length, 1, 'Startup suppresses the underlying focused route');
  assert.equal(h.statuses()[0].props.hidden, false);
  assert.equal(h.statuses()[0].props.style, 'light');
  assertAndroidPolicy(h);
  assert.equal(h.backgrounds.at(-1), '#0D1011');
  h.startup(false);
  assert.equal(h.statuses()[0].props.hidden, false);
  const beforeModal = h.backgrounds.length;
  h.modal(true);
  assert.equal(h.statuses().at(-1).props.hidden, false);
  assertAndroidPolicy(h);
  assert.equal(h.navigation().at(-1).props.style, 'dark');
  assert.equal(h.backgrounds.length, beforeModal, 'Modal icon ownership must not repaint the route window');
  h.modal(false);
  assert.equal(h.statuses().length, 1);
  assert.equal(h.statuses()[0].props.hidden, false);
  assertAndroidPolicy(h);
});

test('blur releases route icon styles and background writes without subscribing to Trade idle state', () => {
  const h = fixture();
  const before = h.backgrounds.length;
  assert.equal(h.chromeListeners, 0);
  h.focus(false);
  assert.equal(h.statuses().length, 0);
  assert.equal(h.navigation().length, 1);
  assertAndroidPolicy(h);
  assert.equal(h.backgrounds.length, before);
  assert.equal(h.chromeListeners, 0);
  h.focus(true);
  assert.equal(h.statuses()[0].props.hidden, false);
  assertAndroidPolicy(h);
  h.unmount(); assert.equal(h.chromeListeners, 0);
  const web = fixture('web');
  assert.equal(web.navigation().length, 0);
  assert.equal(web.backgrounds.length, 0);
});

function androidOwner(platform = 'android') {
  const handlers = new Map(), writes = [], frames = new Map();
  let cleanup, keyboardVisible = false, frame = 0;
  const listen = prefix => (name, handler) => {
    const key = prefix + name;
    handlers.set(key, handler);
    return { remove: () => handlers.delete(key) };
  };
  const state = { currentState: 'active', addEventListener: listen('app:') };
  const react = {
    createElement(type, props) { return { type, props }; },
    useEffect(fn) { cleanup = fn(); },
  };
  react.default = react;
  const { AndroidNavigationBar } = load('src/components/ScreenSystemBars.tsx', {
    react, 'expo-router': {}, 'expo-status-bar': {}, 'expo-system-ui': {},
    'expo-navigation-bar': { NavigationBar: 'NavigationBar', setVisibilityAsync: async value => writes.push(value) },
    'react-native': {
      Platform: { OS: platform }, AppState: state,
      Keyboard: { addListener: listen('keyboard:'), isVisible: () => keyboardVisible },
      Dimensions: { addEventListener: listen('display:'), get: () => ({ width: 390, height: 844 }) },
    },
    '../lib/systemBarOverrides': load('src/lib/systemBarOverrides.ts'), '../lib/tradeChrome': {},
  }, {
    requestAnimationFrame(callback) { frames.set(++frame, callback); return frame; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  const owner = AndroidNavigationBar();
  return {
    owner, handlers, writes, state, frames,
    keyboard(value) { keyboardVisible = value; },
    emit(name, payload) { handlers.get(name)(payload); },
    flush() { for (const callback of frames.values()) callback(); frames.clear(); },
    unmount() { cleanup?.(); },
  };
}

test('Android recovers navigation after a picker, app resume, dialog, rotation and keyboard closure', () => {
  const h = androidOwner();
  assert.equal(h.owner.type, 'NavigationBar');
  assert.equal(h.owner.props.hidden, true);
  assert.deepEqual([...h.handlers.keys()].sort(), ['app:change', 'app:focus', 'display:change', 'keyboard:keyboardDidHide']);
  h.state.currentState = 'background';
  h.emit('app:change', 'background');
  h.emit('app:focus');
  h.flush();
  assert.deepEqual(h.writes, []);
  h.state.currentState = 'active';
  h.emit('app:change', 'active');
  h.emit('app:focus');
  h.flush();
  assert.deepEqual(h.writes, ['hidden'], 'resume and focus coalesce');
  h.emit('app:focus'); // A dismissed dialog can return window focus without changing AppState.
  h.flush();
  assert.equal(h.writes.length, 2);
  h.emit('display:change', { screen: { width: 390, height: 844 }, window: { height: 795 } });
  h.flush();
  assert.equal(h.writes.length, 2, 'never cut short the Android edge swipe when only a window inset changes');
  h.emit('display:change', { screen: { width: 844, height: 390 } });
  h.flush();
  assert.equal(h.writes.length, 3);
  h.keyboard(true);
  h.emit('app:focus');
  h.flush();
  assert.equal(h.writes.length, 3, 'the keyboard controls its own system surface');
  h.keyboard(false);
  h.emit('keyboard:keyboardDidHide');
  h.flush();
  assert.deepEqual(h.writes, Array(4).fill('hidden'));
  h.emit('app:focus');
  h.unmount();
  assert.equal(h.frames.size, 0);
  assert.equal(h.handlers.size, 0);
});

test('the Android navigation owner does nothing on iOS or the web', () => {
  for (const platform of ['ios', 'web']) {
    const h = androidOwner(platform);
    assert.equal(h.owner, null);
    assert.equal(h.handlers.size, 0);
    assert.equal(h.writes.length, 0);
  }
});
