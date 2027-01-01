const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const react = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: initial => ({ current: initial }),
  useCallback: callback => callback,
  useEffect() {},
};
const colors = { bg: '#0D1011', darkBg: '#0D1011', overlay: 'overlay', sheet: 'sheet', sheetBorder: 'sheetBorder' };
const insets = { top: 32, left: 8, right: 12, bottom: 24 };

function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, {
    module, exports: module.exports,
    require(name) { assert.ok(Object.hasOwn(imports, name), `Unexpected import ${name}`); return imports[name]; },
  }, { filename: file });
  return module.exports;
}

function native(platform, width = 390) {
  return {
    Platform: { OS: platform },
    StyleSheet: { absoluteFill: { position: 'absolute' } },
    useWindowDimensions: () => ({ width, height: 844 }),
    ...Object.fromEntries(['ActivityIndicator', 'KeyboardAvoidingView', 'Modal', 'Pressable', 'ScrollView', 'Text', 'TextInput', 'View'].map(name => [name, name])),
  };
}

function nodes(tree) {
  const result = [];
  const visit = value => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    result.push(value);
    if (typeof value.type === 'function' && value.type.name === 'SheetContent') visit(value.type(value.props));
    else visit(value.props?.children);
  };
  visit(tree);
  return result;
}

function design(platform, width = 390, segments = ['disclaimer']) {
  return load('src/components/design.tsx', {
    react,
    '@expo/vector-icons': { Ionicons: 'Ionicons' },
    'expo-router': { router: {}, useSegments: () => segments },
    'react-native': native(platform, width),
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeAreaProvider', SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => insets },
    '../lib/theme': { fonts: {}, ThemeSurface: 'ThemeSurface', useTheme: () => ({ colors }) },
    '../lib/navigation': load('src/lib/navigation.ts'),
    '../lib/responsiveLayout': load('src/lib/responsiveLayout.ts'),
    '../lib/workspace': { useWorkspace: () => ({ storageError: '' }) },
    './AppLogo': { AppLogo: 'AppLogo' },
    './ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars', ModalSystemBars: 'ModalSystemBars' },
    './TradePresentation': {
      TradeSurface: 'TradeSurface', TradeTopBar: 'TradeTopBar', TradeAssetTile: 'TradeAssetTile',
      TradeSparkline: 'TradeSparkline', TradeHeroQuote: 'TradeHeroQuote', TradeChartCard: 'TradeChartCard',
      TradeFooter: 'TradeFooter', TradeActionButton: 'TradeActionButton', TradeSkeleton: 'TradeSkeleton',
    },
  });
}

test('sheet keyboard scrolling stays inside modal cutout bounds and owns its bars only while visible', () => {
  for (const platform of ['android', 'ios', 'web']) {
    const api = design(platform);
    const tree = api.Sheet({ visible: true, onClose() {}, title: 'Confirm', children: 'FORM_PLACEHOLDER' });
    const rendered = nodes(tree);
    assert.equal(tree.type, 'Modal');
    assert.equal(tree.props.statusBarTranslucent, true);
    assert.equal(tree.props.navigationBarTranslucent, true);
    assert.equal(rendered.filter(node => node.type === 'SafeAreaProvider').length, platform === 'web' ? 0 : 1);
    assert.equal(rendered.filter(node => node.type === 'ModalSystemBars').length, 1);
    assert.equal(rendered.some(node => node.type === 'ScreenSystemBars'), false, 'Sheet must release the modal bar entry on close');
    const avoidance = rendered.filter(node => node.type === 'KeyboardAvoidingView');
    assert.equal(avoidance.length, 1);
    assert.equal(avoidance[0].props.behavior, platform === 'web' ? undefined : 'padding');
    const overlay = rendered.find(node => node.type === 'View' && node.props.style.backgroundColor === colors.overlay);
    assert.deepEqual({ top: overlay.props.style.paddingTop, left: overlay.props.style.paddingLeft, right: overlay.props.style.paddingRight },
      { top: insets.top, left: insets.left, right: insets.right });
    const panel = rendered.find(node => node.type === 'SafeAreaView');
    assert.deepEqual(Array.from(panel.props.edges), ['bottom']);
    assert.equal(panel.props.style.maxHeight, '92%');
    assert.equal(panel.props.style.height, undefined);
    const picker = api.Sheet({ visible: true, stableHeight: true, onClose() {}, title: 'Markets', children: 'ONE_RESULT' });
    assert.equal(nodes(picker).find(node => node.type === 'SafeAreaView').props.style.height, '92%');
    const scroll = rendered.find(node => node.type === 'ScrollView');
    assert.equal(scroll.props.automaticallyAdjustKeyboardInsets, false);
    assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled');
    assert.equal(scroll.props.keyboardDismissMode, platform === 'ios' ? 'interactive' : 'on-drag');
    assert.equal(nodes(api.Sheet({ visible: false, onClose() {}, title: 'Confirm' })).some(node => node.type === 'ModalSystemBars'), false);
  }
});

test('shared pages reserve the real bottom obstruction and keep status icons tied to their existing surface', () => {
  for (const [width, segments, expected] of [[390, ['disclaimer'], 46], [390, ['(tabs)', 'news'], 128], [1200, ['(tabs)', 'news'], 56]]) {
    const rendered = nodes(design('android', width, segments).Page({ title: 'Page', subtitle: 'Context', children: 'CONTENT_PLACEHOLDER' }));
    const scroll = rendered.find(node => node.type === 'ScrollView');
    assert.equal(scroll.props.contentContainerStyle.paddingBottom, expected);
    const bars = rendered.find(node => node.type === 'ScreenSystemBars');
    assert.equal(bars.props.style, 'light');
    assert.equal(bars.props.backgroundColor, colors.bg);
  }
});

test('auth-flow forms use one native avoidance mechanism without automatic extra keyboard insets', () => {
  for (const platform of ['android', 'ios', 'web']) {
    const { AuthFlowScreen } = load('src/components/AuthFlowScreen.tsx', {
      react,
      'react-native': native(platform),
      'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
      '../lib/theme': { fonts: {}, ThemeSurface: 'ThemeSurface' },
      '../lib/responsiveLayout': load('src/lib/responsiveLayout.ts'),
      './AppLogo': { AppLogo: 'AppLogo' },
      './design': { Icon: 'Icon', Label: 'Label' },
      './ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars' },
    });
    const rendered = nodes(AuthFlowScreen({ title: 'Account access', detail: 'Continue', icon: 'key-outline', children: 'FORM_PLACEHOLDER' }));
    const avoidance = rendered.filter(node => node.type === 'KeyboardAvoidingView');
    assert.equal(avoidance.length, 1);
    assert.equal(avoidance[0].props.behavior, platform === 'web' ? undefined : 'padding');
    const scroll = rendered.find(node => node.type === 'ScrollView');
    assert.equal(scroll.props.automaticallyAdjustKeyboardInsets, false);
    assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled');
    const bars = rendered.find(node => node.type === 'ScreenSystemBars');
    assert.equal(bars.props.style, 'dark');
    assert.equal(bars.props.backgroundColor, '#F4F3EF');
  }
});

test('the emerald glass navigation follows the keyboard, selection, orientation and full-screen mode', () => {
  let viewport = { width: 390, height: 844 };
  const slots = [];
  const effects = [];
  const listeners = new Map();
  const removed = [];
  let cursor = 0;
  const hooks = {
    createElement: react.createElement, useContext: () => false,
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useEffect(effect) { const i = cursor++; if (!(i in slots)) { slots[i] = true; effects.push(effect); } },
  };
  const chrome = { active: true, fullScreen: false, enabled: true, hidden: true, blocked: false };
  const { FloatingTabBar } = load('src/components/FloatingTabBar.tsx', {
    react: hooks,
    '@expo/vector-icons': { Ionicons: 'Ionicons' },
    'react-native': {
      ...native('android'), useWindowDimensions: () => viewport,
      Animated: { Value: class { setValue() {} interpolate() { return 0; } }, View: 'AnimatedView' },
      StyleSheet: { create: value => value },
      Keyboard: { isVisible: () => false, addListener(event, callback) { listeners.set(event, callback); return { remove() { removed.push(event); listeners.delete(event); } }; } },
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    '../lib/navigation': load('src/lib/navigation.ts'),
    '../lib/theme': { fonts: {}, useTheme: () => ({ colors: { onActiveTab: '#063C2E', activeTab: '#D9F6E9' } }) },
    '../lib/workspace': { useWorkspace: () => ({ language: 'en' }) },
    '../lib/useReducedMotion': { useReducedMotion: () => true },
    './GlassMaterial': { NavigationGlass: 'NavigationGlass', SelectionGlass: 'SelectionGlass', useSolidGlass: () => false },
    '../lib/tradeChrome': { tradeChrome: { subscribe: () => () => {}, getSnapshot: () => chrome } },
  });
  const routes = ['practice', 'learn', 'analyse', 'top', 'profile', 'news'].map(name => ({ name, key: name }));
  const events = [];
  const props = { state: { index: 0, routes }, descriptors: Object.fromEntries(routes.map(({ name }) => [name, { options: { title: name } }])), emitter: { emit: event => { events.push(event.target); return {}; } }, navigateToTab(key) { props.state.index = routes.findIndex(route => route.key === key); } };
  const render = () => { cursor = 0; return FloatingTabBar(props); };
  const initial = render();
  assert.equal(nodes(initial).find(n => n.type === 'NavigationGlass').props.vertical, false);
  nodes(initial).find(n => n.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 358 } } });
  assert.equal(nodes(render()).filter(n => n.type === 'SelectionGlass').length, 1);
  assert.equal(nodes(initial).find(n => n.props.style?.[1]?.bottom).props.style[1].bottom, insets.bottom + 12);
  const cleanup = effects.splice(0).map(effect => effect()).filter(Boolean);
  const tabs = () => nodes(render()).filter(n => n.props.accessibilityRole === 'tab');
  assert.equal(tabs().length, 5);
  tabs()[3].props.onPress();
  assert.deepEqual(events, ['top']);
  assert.equal(tabs()[3].props.accessibilityState.selected, true);
  const horizontal = nodes(render()).find(n => n.type === 'AnimatedView').props;
  assert.equal(horizontal.pointerEvents, 'none');
  assert.equal(horizontal.style[1].width, (358 - 16) / 5);
  assert.ok('translateX' in horizontal.style[1].transform[0]);
  viewport = { width: 1180, height: 820 };
  const rail = nodes(render());
  assert.equal(rail.find(n => n.type === 'NavigationGlass').props.vertical, true);
  rail.find(n => n.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 88 } } });
  const vertical = nodes(render()).find(n => n.type === 'AnimatedView').props.style[1];
  assert.equal(vertical.width, 72);
  assert.equal(vertical.height, 48);
  assert.ok('translateY' in vertical.transform[0]);
  assert.equal(tabs().filter(n => n.props.accessibilityState.selected).length, 1);
  viewport = { width: 390, height: 844 };
  chrome.blocked = true; assert.equal(tabs().length, 5);
  chrome.fullScreen = true; assert.equal(render(), null);
  chrome.fullScreen = false; assert.equal(tabs().length, 5);
  chrome.fullScreen = true; chrome.active = false; assert.equal(tabs().length, 5);
  listeners.get('keyboardDidShow')();
  assert.equal(render(), null);
  listeners.get('keyboardDidHide')();
  assert.equal(nodes(render()).find(n => n.props.style?.[1]?.bottom).props.style[1].bottom, insets.bottom + 12);
  cleanup.forEach(effect => effect());
  assert.deepEqual(removed.sort(), ['keyboardDidHide', 'keyboardDidShow']);
});

test('glass is decorative, confines Android blur to the dock, and stays opaque with reduced transparency', () => {
  const surface = load('src/components/GlassMaterial.tsx', {
    react: { ...react, memo: component => component, useId: () => 'navigation' },
    'react-native': { ...native('android'), StyleSheet: { create: styles => styles, absoluteFill: {} } },
    'react-native-svg': { __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Path: 'Path', Rect: 'Rect', Stop: 'Stop' },
    'expo-blur': { BlurTargetView: 'BlurTargetView', BlurView: 'BlurView' },
    './headerColors': load('src/components/headerColors.ts'),
  });
  for (const vertical of [true, false]) {
    const dock = surface.NavigationGlass({ vertical, solid: false });
    assert.equal(dock.props.pointerEvents, 'none');
    assert.equal(dock.props.importantForAccessibility, 'no-hide-descendants');
    const target = nodes(dock).find(n => n.type === 'BlurTargetView');
    const lens = nodes(dock).find(n => n.type === surface.GlassLens);
    const blur = nodes(surface.GlassLens(lens.props)).find(n => n.type === 'BlurView');
    assert.equal(blur.props.blurTarget, target.props.ref);
    assert.equal(blur.props.blurMethod, 'dimezisBlurViewSdk31Plus');
    const solid = surface.NavigationGlass({ vertical, solid: true });
    assert.equal(nodes(solid).some(n => n.type === 'BlurTargetView' || n.type === surface.GlassLens), false);
    assert.equal(solid.props.style.at(-1).backgroundColor, '#075440');
    assert.equal(surface.SelectionGlass({ solid: true }), null);
  }
});

function tabsHarness(platform, chrome) {
  let hydrating = platform === 'web';
  const navigation = load('src/lib/navigation.ts');
  const { default: Layout } = load('src/app/(tabs)/_layout.tsx', {
    react: { ...react, useSyncExternalStore: (_subscribe, get, server) => hydrating ? server() : get() },
    'react-native': native(platform, 1200), 'expo-router': { Tabs: 'Tabs' },
    '../../lib/tradeChrome': { tradeChrome: { getSnapshot: () => chrome, getServerSnapshot: () => chrome } },
    '../../lib/theme': { useTheme: () => ({ colors: { bg: 'theme' } }), useTradeColors: () => ({ bg: 'trade' }) },
    '../../components/reference': { referenceColors: { bg: 'light' } },
    '../../lib/haptics': {}, '../../lib/navigation': navigation, '../../components/FloatingTabBar': {},
    '../../lib/workspace': { useWorkspace: () => ({ t: label => label }) },
  });
  return { Layout, navigation, finishHydration: () => { hydrating = false; } };
}

test('web waits for the browser viewport before mounting the tab layout behind the splash', () => {
  const { Layout, finishHydration } = tabsHarness('web', { active: false, fullScreen: false });
  assert.equal(Layout(), null);
  finishHydration();
  const tabs = nodes(Layout()).find(node => node.type === 'Tabs');
  assert.equal(tabs.props.screenOptions.tabBarPosition, 'left');
});

test('large screens paint the margin behind the floating rail, with no margin in full screen', () => {
  const chrome = { active: true, fullScreen: false };
  const { Layout, navigation } = tabsHarness('android', chrome);
  const background = () => nodes(Layout()).find(node => node.type === 'View').props.style.backgroundColor;
  const margin = () => nodes(Layout()).find(node => node.type === 'Tabs').props.screenOptions.sceneStyle.marginLeft;
  assert.equal(background(), 'trade');
  assert.equal(margin(), navigation.navigationLayout.railWidth);
  chrome.fullScreen = true;
  assert.equal(margin(), 0);
  chrome.active = false;
  assert.equal(margin(), navigation.navigationLayout.railWidth);
  assert.equal(background(), 'theme');
});
