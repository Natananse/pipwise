const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, { module, exports: module.exports, process: { env: {} }, require(name) {
    assert.ok(name in imports, `Unexpected import ${name}`); return imports[name];
  } }, { filename: file });
  return module.exports;
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join(' ');
  if (node == null || typeof node === 'boolean') return '';
  return typeof node === 'object' ? text(node.props?.children) : String(node);
}
function all(node) {
  if (Array.isArray(node)) return node.flatMap(all);
  return node && typeof node === 'object' ? [node, ...all(node.props.children)] : [];
}
function style(value) {
  if (typeof value === 'function') return style(value({ pressed: false }));
  return Array.isArray(value) ? Object.assign({}, ...value.map(style)) : value || {};
}

// Exercises the actual route and presentation components. Closed sheets omit
// their children, so hidden disclaimers cannot pass the clean-screen checks.
// Native painting, font layout, scrolling and animation timing remain device checks.
function fixture({ params = {}, dark = false, preferences, lastSymbol, loaded = true, ready = true, favorites = ['EUR/USD', 'BTC/USD'], reducedMotion = true,
  width = 390, height = 844, insets = { top: 30, bottom: 24, left: 7, right: 9 }, storageError = '' } = {}) {
  const market = load('src/lib/market.ts');
  const marketTypes = load('src/lib/marketTypes.ts', { './market': market });
  const navigation = load('src/lib/navigation.ts');
  const tokens = load('src/lib/tradeTheme.ts');
  const { createDemoMarket } = load('src/lib/demoMarket.ts', { './market': market, './marketTypes': marketTypes });
  const feed = createDemoMarket({ now: () => Date.UTC(2026, 10, 5, 12), seed: 71 });
  const instances = new Map(), calls = [], animations = [], backListeners = new Set(), chromeCalls = [];
  let probeIdentity = 0, focused = true, keyboardVisible = false;
  let current, tree, pending, visited, dirty, paused = false, haptics = 0, demoSubscriptions = 0;
  const workspace = { preferences, lastSymbol, loaded, wallet: { cash: 10000, positions: [], history: [] }, favorites: [...favorites], storageError,
    update(patch) { Object.assign(workspace, patch); },
    toggle(key, value) {
      assert.equal(key, 'favorites');
      workspace.favorites = workspace.favorites.includes(value) ? workspace.favorites.filter(item => item !== value) : [...workspace.favorites, value];
    } };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) {
      const record = current, index = record.cursor++;
      if (!(index in record.slots)) record.slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [record.slots[index].value, next => {
        const before = record.slots[index].value;
        record.slots[index].value = typeof next === 'function' ? next(before) : next;
        dirty ||= before !== record.slots[index].value;
      }];
    },
    useRef(initial) { return (current.slots[current.cursor++] ??= { current: initial }); },
    useMemo(callback, deps) {
      const index = current.cursor++, before = current.slots[index];
      if (!before || deps.some((dep, i) => dep !== before.deps[i])) current.slots[index] = { value: callback(), deps };
      return current.slots[index].value;
    },
    useEffect(callback, deps) {
      const record = current, index = record.cursor++, before = record.slots[index];
      if (!before?.deps || !deps || deps.some((dep, i) => dep !== before.deps[i])) pending.push(() => {
        before?.cleanup?.(); record.slots[index] = { deps, cleanup: callback() };
      });
    },
  };
  react.default = react;
  class AnimatedValue {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate() { return 0; }
  }
  const native = {
    ...Object.fromEntries(['Pressable', 'ScrollView', 'Text', 'View', 'KeyboardAvoidingView'].map(name => [name, name])),
    BackHandler: { addEventListener(_name, callback) { backListeners.add(callback); return { remove: () => backListeners.delete(callback) }; } },
    Keyboard: { dismiss() {} },
    Platform: { OS: 'android' }, StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width, height }),
    Animated: {
      View: 'Animated.View', Text: 'Animated.Text', Value: AnimatedValue,
      timing(value, config) { animations.push(config); return { start() { value.setValue(config.toValue); }, stop() {} }; },
      parallel(items) { return { start() { items.forEach(item => item.start()); }, stop() { items.forEach(item => item.stop()); } }; },
    },
  };
  const palette = dark ? tokens.darkTradeColors : tokens.tradeColors;
  const theme = { useTradeColors: () => palette, useTheme: () => ({ colors: { bg: palette.bg, darkBg: tokens.darkTradeColors.bg } }), fonts: { medium: 'Medium', bold: 'Bold', extraBold: 'ExtraBold', semibold: 'SemiBold' }, ThemeSurface: 'ThemeSurface' };
  const motion = { useReducedMotion: () => reducedMotion };
  const presentations = load('src/components/TradePresentation.tsx', {
    './BalanceHeader': require('./support/balance-header.cjs')(load, react, width),
    react, 'react-native': native, '@expo/vector-icons': { Ionicons: 'Ionicons' },
    'react-native-svg': { __esModule: true, default: 'Svg', Path: 'Path' },
    '../lib/theme': theme, '../lib/tradeTheme': tokens, '../lib/useReducedMotion': motion,
    './ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars' },
  });
  const design = {
    ...presentations,
    ...Object.fromEntries(['AppInput', 'ErrorState', 'Icon', 'Label', 'Row'].map(name => [name, name])),
    AppButton: ({ label, onPress, ...props }) => react.createElement('Pressable', { ...props, onPress, accessibilityRole: 'button', accessibilityLabel: label }, label),
    Sheet: ({ visible, children, ...props }) => visible ? react.createElement('Sheet', { ...props, visible }, children) : null,
  };
  const router = {
    push(route) { calls.push({ action: 'push', route }); },
    setParams(next) { params = { ...params, ...next }; },
  };
  const chartProbe = props => { const [identity] = react.useState(() => ++probeIdentity); return react.createElement('TradingChart', { ...props, identity }); };
  const orderProbe = props => { const [identity] = react.useState(() => ++probeIdentity); return react.createElement('OrderBottomSheet', { ...props, identity }); };
  const { default: Trade } = load('src/app/(tabs)/practice.tsx', {
    'react-native-gesture-handler': { GestureHandlerRootView: 'GestureHandlerRootView', GestureDetector: 'GestureDetector', useNativeGesture: config => ({ config }) },
    'react-native-reanimated': { useSharedValue: value => ({ value }) },
    react, 'react-native': native, 'expo-router': { router, useLocalSearchParams: () => params, useIsFocused: () => focused },
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    '../../components/MarketBadge': { MarketBadge: 'MarketBadge' },
    '../../components/LiveMarkets': { LiveMarkets: 'LiveMarkets' },
    '../../components/PositionCalculator': { PositionCalculator: 'PositionCalculator' },
    '../../lib/contracts': load('src/lib/contracts.ts'),
    '../../lib/tradeLabels': require('./support/local.cjs').local()('src/lib/tradeLabels'),
    '../../components/OrderBottomSheet': { OrderBottomSheet: orderProbe },
    '../../components/TradingChart': { TradingChart: chartProbe },
    '../../components/design': design, '../../lib/haptics': { lightHaptic() { haptics++; } },
    '../../lib/walkthrough': require('./support/local.cjs').local()('src/lib/walkthrough'),
    '../../lib/market': market, '../../lib/marketTypes': marketTypes,
    '../../lib/marketVisuals': { marketVisual: asset => ({ label: asset.name }) },
    '../../lib/navigation': navigation, '../../lib/simulator': { summary: () => ({ equity: workspace.wallet.cash }) },
    '../../lib/theme': theme, '../../lib/useReducedMotion': motion, '../../lib/workspace': { useWorkspace: () => workspace },
    '../../lib/uiPreferences': { useUiPreferences: () => ({ immersive: true }) },
    '../../lib/useTradingWindow': { useTradingWindow: () => ({ width, height, fontScale: 1, landscape: width > height, keyboardVisible, onInputFocus() {}, onInputBlur() {} }) },
    '../../lib/tradingLayout': load('src/lib/tradingLayout.ts'),
    '../../lib/tradeChrome': { tradeChrome: { configure: (...args) => chromeCalls.push(args), release() {}, reveal() {}, hide() {} } },
    '../../lib/demoMarketProvider': { useDemoMarket: () => {
      demoSubscriptions++;
      const snapshot = feed.getSnapshot();
      return { market: feed, quotes: Object.fromEntries(Object.entries(snapshot.quotes).map(([symbol, quote]) => [symbol, quote.price])),
        paused, setPaused(next) { paused = next; }, ready, storageError: '' };
    } },
  });
  function expand(node, location) {
    if (Array.isArray(node)) return node.map((child, index) => expand(child, `${location}.${index}`));
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      const id = `${location}:${node.type.name}:${node.props.key ?? ''}`;
      if (!instances.has(id)) instances.set(id, { slots: [], cursor: 0 });
      const record = instances.get(id), parent = current;
      current = record; current.cursor = 0; visited.add(id);
      const result = node.type(node.props); current = parent;
      return expand(result, `${id}.view`);
    }
    return { ...node, props: { ...node.props, children: expand(node.props.children, `${location}.children`) } };
  }
  function render() {
    for (let attempt = 0; attempt < 15; attempt++) {
      dirty = false; visited = new Set(); pending = [];
      tree = expand(react.createElement(Trade, {}), 'root');
      for (const [id, record] of instances) if (!visited.has(id)) { record.slots.forEach(slot => slot?.cleanup?.()); instances.delete(id); }
      pending.forEach(effect => effect());
      if (!dirty) return;
    }
    throw new Error('Unexpected render loop');
  }
  render();
  return {
    calls, animations, workspace, tokens, navigation, feed, render, chromeCalls,
    get haptics() { return haptics; }, get demoSubscriptions() { return demoSubscriptions; },
    all: () => all(tree), text: () => text(tree), nodes: type => all(tree).filter(node => node.type === type),
    node: type => all(tree).find(node => node.type === type),
    press(label) {
      const action = all(tree).find(node => node.props.accessibilityLabel === label);
      assert.ok(action, `Missing visible action ${label}`); action.props.onPress(); render();
    },
    input(label, value) { const field = all(tree).find(node => node.type === 'AppInput' && node.props.label === label); assert.ok(field); field.props.onChangeText(value); render(); },
    tick() { if (!paused) feed.tick(feed.getSnapshot().asOf + 1000); render(); },
    updateReady(next) { ready = next; render(); },
    resize(nextWidth, nextHeight) {
      width = nextWidth; height = nextHeight; render();
      const body = all(tree).find(node => node.type === 'View' && typeof node.props.onLayout === 'function');
      body.props.onLayout({ nativeEvent: { layout: { width: width - insets.left - insets.right, height: height - 100 } } }); render();
    },
    fullscreen(next) { all(tree).find(node => node.type === 'TradingChart').props.onFullScreenChange(next); render(); },
    frame(next) { all(tree).find(node => node.type === 'TradingChart').props.external.onTimeframeChange(next); render(); },
    back() { const handled = [...backListeners].some(callback => callback()); render(); return handled; },
    focus(next) { focused = next; render(); },
    keyboard(next) { keyboardVisible = next; render(); },
  };
}

test('default Trade renders the actual bright surface with one practice label and one Buy/Sell bar', () => {
  const h = fixture();
  assert.equal(h.node('ThemeSurface'), undefined);
  const rootStyle = style(h.node('View').props.style);
  assert.equal(rootStyle.backgroundColor, '#F7F5EF');
  assert.equal(rootStyle.paddingLeft, 7);
  assert.equal(rootStyle.paddingRight, 9);
  assert.equal(h.node('ScreenSystemBars').props.style, 'light');
  assert.equal(h.node('ScreenSystemBars').props.navigationStyle, 'dark');
  assert.ok(h.nodes('View').some(n => style(n.props.style)?.backgroundColor === '#042E25'));
  assert.equal(h.nodes('BlurTargetView').length, 1);
  assert.equal(h.nodes('BlurView').length, 2);
  assert.equal(h.nodes('Pressable').find(n => n.props.accessibilityLabel === 'Open portfolio').props.accessibilityValue.text, 'Virtual equity $10,000.00');
  assert.equal(h.node('TradingChart').props.presentation, 'trade');
  assert.equal(h.nodes('Label').filter(node => text(node).trim() === 'Practice money · Simulated prices').length, 1);
  assert.deepEqual(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'button').map(node => node.props.accessibilityLabel).sort(), ['About this practice', 'Buy', 'Choose market, EUR/USD', 'Open portfolio', 'Position size calculator', 'Price went up. Did I profit?', 'Sell']);
  assert.equal(h.nodes('Sheet').length, 0);
  assert.doesNotMatch(h.text(), /THE TRADING ROOM|Explore Pro|Moving simulated prices|No live market feed|Build your edge|One market\./);
  assert.equal(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'tab').length, 7);
  assert.equal(h.nodes('Svg').filter(n => n.props.viewBox === '0 0 48 22').length, 7, 'Every market pill uses its actual recent-candle sparkline');
  assert.equal(h.nodes('ScrollView').find(node => node.props.horizontal).props.snapToInterval, 160);
});

test('dark theme, calculator and fee challenge carry the selected market without opening a ticket', () => {
  const h = fixture({ dark: true });
  assert.equal(h.node('ScreenSystemBars').props.style, 'light');
  assert.equal(style(h.node('View').props.style).backgroundColor, h.tokens.darkTradeColors.bg);
  h.press('BTC/USD, Bitcoin');
  h.press('Position size calculator');
  assert.equal(h.node('PositionCalculator').props.asset.symbol, 'BTC/USD');
  assert.equal(h.node('OrderBottomSheet').props.direction, null);
  h.node('PositionCalculator').props.onClose();
  h.render();
  assert.equal(h.node('PositionCalculator'), undefined);
  h.press('Price went up. Did I profit?');
  assert.equal(h.calls.at(-1).route.params.code, 'PW21');
});

test('the Trade chart and its native scrolling parent share a gesture and enabled flag', () => {
  const h = fixture();
  const scroll = h.node('GestureDetector');
  assert.equal(scroll.props.children[0].type, 'ScrollView');
  const parent = h.node('TradingChart').props.parentScroll;
  assert.equal(parent.gesture, scroll.props.gesture);
  assert.equal(parent.enabled, scroll.props.gesture.config.enabled);
});

test('details keep truthful simulation, fee and manual-target explanations reachable off the main page', () => {
  const h = fixture();
  h.press('About this practice');
  assert.equal(h.node('Sheet').props.title, 'Practice details');
  assert.match(h.text(), /Moving simulated prices/);
  assert.match(h.text(), /No live market feed/);
  assert.match(h.text(), /Entry and closing each incur a 0\.02% simulated fee/);
  assert.match(h.text(), /reminders unless you choose automatic simulated exits/);
  assert.match(h.text(), /100,000 EUR/);
  assert.match(h.text(), /50% or below/);
  assert.match(h.text(), /UTC opening times/);
  h.press('Pause simulated market');
  const before = h.node('TradingChart').props.asset.price;
  h.tick(); assert.equal(h.node('TradingChart').props.asset.price, before);
  h.press('Resume simulated market'); h.tick();
  assert.notEqual(h.node('TradingChart').props.asset.price, before);
  h.press('Full trading disclaimer');
  assert.equal(h.calls.at(-1).route, '/disclaimer');
  assert.equal(h.nodes('Sheet').length, 0);
  assert.doesNotMatch(h.text(), /No live market feed/);
});

test('selector search, favorites and selection update the same chart and order source', () => {
  const h = fixture();
  h.press('About this practice'); h.press('Markets and watchlist');
  assert.equal(h.node('Sheet').props.title, 'Markets and watchlist');
  assert.equal(h.node('Sheet').props.stableHeight, true);
  h.input('Find a market', 'gold');
  assert.ok(h.all().some(node => node.props.accessibilityLabel === 'Select XAU/USD'));
  assert.ok(!h.all().some(node => node.props.accessibilityLabel === 'Select EUR/USD'));
  h.press('Add XAU/USD to watchlist');
  assert.ok(h.workspace.favorites.includes('XAU/USD'));
  h.input('Find a market', ''); h.press('Watchlist (3)');
  assert.equal(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'tab').length, 3);
  h.press('Remove XAU/USD from watchlist');
  assert.equal(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'tab').length, 2);
  h.press('Select BTC/USD');
  assert.equal(h.nodes('Sheet').length, 0);
  const chart = h.node('TradingChart');
  assert.equal(chart.props.asset.symbol, 'BTC/USD');
  assert.equal(chart.props.asset.price, chart.props.external.candles.at(-1).close);
  assert.equal(chart.props.asset.price, h.node('OrderBottomSheet').props.asset.price);
  assert.equal(chart.props.keyLevels.length, 5);
  h.press('Buy'); assert.equal(h.node('OrderBottomSheet').props.direction, 'buy');
  h.press('Sell'); assert.equal(h.node('OrderBottomSheet').props.direction, 'sell');
  h.tick();
  assert.equal(h.node('TradingChart').props.asset.price, h.node('OrderBottomSheet').props.asset.price);
});

test('empty watchlists recover without replacing the selected market or inventing quotes', () => {
  const h = fixture({ favorites: [] });
  h.press('About this practice'); h.press('Markets and watchlist'); h.press('Watchlist (0)');
  assert.match(h.text(), /Your watchlist is empty/);
  assert.equal(h.node('TradingChart').props.asset.symbol, 'EUR/USD');
  assert.equal(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'tab').length, 0);
  h.press('Browse all markets');
  assert.equal(h.nodes('Pressable').filter(node => node.props.accessibilityRole === 'tab').length, 7);
  assert.equal(h.node('TradingChart').props.asset.price, h.feed.getQuote('EUR/USD').price);
});

test('selection from a filtered watchlist scrolls to its visible pill', () => {
  const h = fixture({ favorites: ['EUR/USD', 'XAU/USD'] });
  h.press('About this practice'); h.press('Markets and watchlist'); h.press('Watchlist (2)');
  const scrolls = [];
  h.nodes('ScrollView').find(node => node.props.horizontal).props.ref.current = { scrollTo: value => scrolls.push(value) };
  h.press('Select XAU/USD');
  assert.equal(h.node('TradingChart').props.asset.symbol, 'XAU/USD');
  assert.ok(scrolls.at(-1).x < 160, 'The selected pill is second in this watchlist, rather than sixth in all markets');
});

test('safe insets and dock clearance remain reserved with scrollable actions below the market selector and a separate ticket', () => {
  const h = fixture();
  const header = h.nodes('View').find(node => style(node.props.style).paddingTop === 38);
  assert.ok(header, 'Header retains the top safe inset plus spacing');
  const content = h.nodes('ScrollView').find(node => !node.props.horizontal);
  const body = h.nodes('View').find(node => typeof node.props.onLayout === 'function');
  assert.equal(style(body.props.style).paddingBottom, h.navigation.tabBarClearance(24) + 8,
    'Reserve navigation outside the scroll viewport so it cannot cover the chart or order actions');
  assert.equal(content.props.contentContainerStyle.paddingBottom, 16);
  assert.equal(style(content.props.style).flex, 1);
  assert.equal(content.props.automaticallyAdjustKeyboardInsets, false);
  assert.equal(h.nodes('KeyboardAvoidingView').length, 1);
  assert.equal(h.node('OrderBottomSheet').props.direction, null);
  assert.deepEqual(all(content).filter(node => ['Buy', 'Sell'].includes(node.props.accessibilityLabel)).map(node => node.props.accessibilityLabel), ['Sell', 'Buy']);
  assert.equal(style(h.nodes('View').find(n => n.props.onLayout).props.style).paddingBottom, h.navigation.tabBarClearance(24) + 8);
  assert.equal(h.nodes('OrderBottomSheet').length, 1);
});

test('Trade viewport reserves the compact dock, side rail and fullscreen system inset after resize', () => {
  const h = fixture();
  const reservedBottom = () => style(h.nodes('View').find(node => typeof node.props.onLayout === 'function').props.style).paddingBottom;
  h.resize(760, 390);
  assert.equal(reservedBottom(), h.navigation.tabBarClearance(24, true) + 8);
  h.resize(1200, 800);
  assert.equal(reservedBottom(), 24 + 12, 'The side rail does not reserve a bottom dock');
  h.fullscreen(true);
  assert.equal(reservedBottom(), 24 + 8, 'Fullscreen leaves breathing room above the system bottom inset');
  h.resize(390, 844);
  assert.equal(reservedBottom(), 24 + 8);
  h.fullscreen(false);
  assert.equal(reservedBottom(), h.navigation.tabBarClearance(24) + 8);
  h.keyboard(true);
  assert.equal(reservedBottom(), 8, 'The hidden dock is not reserved again above the keyboard');
  h.keyboard(false);
  assert.equal(reservedBottom(), h.navigation.tabBarClearance(24) + 8);
});

test('repeated rotation and fullscreen preserve one chart/order instance, selected asset and timeframe', () => {
  const h = fixture();
  h.press('BTC/USD, Bitcoin');
  h.frame('15m');
  h.press('Buy');
  const chart = h.node('TradingChart');
  const order = h.node('OrderBottomSheet');
  const chartIdentity = chart.props.identity, orderIdentity = order.props.identity;
  const chartKey = chart.props.key, orderKey = order.props.key;
  const assertStable = () => {
    assert.equal(h.nodes('TradingChart').length, 1);
    assert.equal(h.nodes('OrderBottomSheet').length, 1);
    assert.equal(h.node('TradingChart').props.identity, chartIdentity);
    assert.equal(h.node('OrderBottomSheet').props.identity, orderIdentity);
    assert.equal(h.node('TradingChart').props.key, chartKey);
    assert.equal(h.node('OrderBottomSheet').props.key, orderKey);
    assert.equal(h.node('TradingChart').props.asset.symbol, 'BTC/USD');
    assert.equal(h.node('TradingChart').props.external.timeframe, '15m');
    assert.equal(h.node('OrderBottomSheet').props.asset.symbol, 'BTC/USD');
  };
  for (let cycle = 0; cycle < 3; cycle++) {
    h.resize(760, 390);
    assertStable();
    assert.equal(h.node('TradingChart').props.fill, true);
    h.fullscreen(true); assertStable();
    assert.equal(h.node('TradingChart').props.fullScreen, true);
    h.resize(390, 844); assertStable();
    if (cycle % 2) h.fullscreen(false); else assert.equal(h.back(), true);
    assertStable();
    assert.equal(h.node('TradingChart').props.fullScreen, false);
    h.tick(); assertStable();
  }
  h.press('Sell');
  assertStable();
  assert.equal(h.node('OrderBottomSheet').props.direction, 'sell', 'Side changes must not discard the draft by changing its component key');
});

test('a blurred full-screen Trade releases Android Back to the newly focused route', () => {
  const h = fixture();
  h.fullscreen(true);
  h.focus(false);
  assert.equal(h.back(), false, 'A kept-alive Trade must not consume another screen’s Back event');
  assert.equal(h.node('TradingChart').props.fullScreen, true, 'Leaving focus does not clear the retained chart state');
  h.focus(true);
  assert.equal(h.back(), true);
  assert.equal(h.node('TradingChart').props.fullScreen, false);
});

test('readiness uses the actual skeleton and disables order entry until data is ready', () => {
  const h = fixture({ ready: false });
  assert.ok(h.all().some(node => node.props.accessibilityLabel === 'Preparing your practice workspace' && node.props.accessibilityState?.busy));
  assert.equal(h.node('TradingChart'), undefined);
  assert.ok(!h.all().some(node => ['Buy', 'Sell'].includes(node.props.accessibilityLabel)));
  h.updateReady(true);
  assert.ok(h.node('TradingChart'));
  assert.ok(h.all().some(node => node.props.accessibilityLabel === 'Buy'));
});

test('a pending automatic exit disables both sides and keeps save recovery accessible', () => {
  const h = fixture();
  Object.assign(h.workspace, { automaticExitPending: true, storageError: 'Automatic exit pending', retrySave: () => {
    h.workspace.automaticExitPending = false;
    h.workspace.storageError = '';
  } });
  h.render();
  assert.equal(h.all().filter(n => ['Buy','Sell'].includes(n.props.accessibilityLabel) && n.props.disabled).length, 2);
  h.press('Buy');
  assert.equal(h.node('OrderBottomSheet').props.direction, null);
  h.node('ErrorState').props.retry();
  h.render();
  h.press('Sell');
  assert.equal(h.node('OrderBottomSheet').props.direction, 'sell');
});

test('price changes respect reduced motion and only user actions trigger haptics', () => {
  const reduced = fixture(); reduced.tick();
  assert.equal(reduced.animations.length, 0);
  assert.equal(reduced.haptics, 0);
  const moving = fixture({ reducedMotion: false }); moving.tick();
  assert.ok(moving.animations.length > 0);
  assert.ok(moving.animations.every(animation => animation.duration <= 300 && animation.isInteraction === false));
  assert.equal(moving.haptics, 0);
  moving.press('Buy'); assert.equal(moving.haptics, 1);
});

test('explicit provider mode keeps its existing presentation and does not subscribe to demo prices', () => {
  const h = fixture({ params: { mode: 'markets', symbol: 'BTC/USD' } });
  assert.equal(h.node('ThemeSurface').props.tone, 'dark');
  assert.equal(h.node('LiveMarkets').props.initialSymbol, 'BTC/USD');
  assert.equal(h.node('TradingChart'), undefined);
  assert.equal(h.demoSubscriptions, 0);
  assert.equal(h.node('ScreenSystemBars'), undefined);
});

test('equity opens the portfolio and the active order side is exposed to assistive technology', () => {
  const h = fixture();
  for (const side of ['Buy', 'Sell']) {
    h.press(side);
    const buttons = h.nodes('Pressable').filter(n => ['Buy', 'Sell'].includes(n.props.accessibilityLabel));
    const selected = buttons.filter(n => n.props.accessibilityState.selected);
    assert.deepEqual(selected.map(n => n.props.accessibilityLabel), [side]);
  }
  h.press('Open portfolio');
  assert.equal(h.calls.at(-1).route, '/portfolio');
});

test('Gold onboarding offers an optional XAU exercise, remembers a different market, and preserves the normal wallet', () => {
  const preferences={experience:'Complete beginner',markets:['Gold and Silver'],goal:'Practice trading'};
  const h = fixture({preferences});
  assert.equal(h.node('TradingChart').props.asset.symbol,'XAU/USD');
  assert.match(h.text(),/Try XAU\/USD step by step/);
  h.press('Skip');
  assert.equal(h.workspace.dismissedGuide,true);
  h.press('EUR/USD, Euro / US Dollar');
  assert.equal(h.workspace.lastSymbol,'EUR/USD');
  const returned=fixture({preferences,lastSymbol:h.workspace.lastSymbol});
  assert.equal(returned.node('TradingChart').props.asset.symbol,'EUR/USD');
  assert.equal(h.workspace.wallet.cash,10000);
  assert.equal(h.workspace.wallet.positions.length,0);
  h.press('Price went up. Did I profit?');
  assert.equal(h.calls.at(-1).route.params.code,'PW21');
});

test('the home candle countdown and executable quote pause together and restart at a minute boundary', () => {
  const h=fixture();
  const plot=()=>h.node('TradingChart').props;
  const clock=()=>plot().external.clock;
  assert.equal(clock().remaining,60);
  h.tick();
  assert.equal(clock().remaining,59);
  clock().toggle();
  const price=plot().asset.price;
  h.tick();
  assert.equal(clock().paused,true);
  assert.equal(clock().remaining,59);
  assert.equal(plot().asset.price,price);
  clock().toggle();
  for(let i=0;i<59;i++)h.tick();
  assert.equal(clock().remaining,60);
  assert.equal(plot().external.candles.at(-1).close,plot().asset.price);
});


test('the portrait chart comes before the market list, and the selected pair opens a fresh search', () => {
  const h = fixture({ width: 360, height: 740 });
  const nodes = h.all();
  assert.ok(nodes.indexOf(h.node('TradingChart')) < nodes.findIndex(n => n.props.accessibilityRole === 'tab'));
  h.press('Choose market, EUR/USD');
  h.input('Find a market', 'gold');
  h.press('Select XAU/USD');
  h.press('Choose market, XAU/USD');
  assert.equal(h.node('AppInput').props.value, '');
  h.press('Select BTC/USD');
  assert.equal(h.node('TradingChart').props.asset.symbol, 'BTC/USD');
});

test('the suggested action precedes the chart and reflects onboarding goals without changing the wallet', () => {
  for (const [goal, action, route] of [
    ['Learn financial markets', 'Open my lessons', '/(tabs)/learn'],
    ['Understand market analysis', 'Practice reading a chart', { pathname: '/(tabs)/analyse', params: { open: 'charts' } }],
    ['Practice trading', 'Try EUR/USD step by step', '/walkthrough'],
    ['Improve strategies', 'Try a market replay', '/replay'],
  ]) {
    const preferences = { experience: goal === 'Improve strategies' ? 'Experienced' : 'Complete beginner', markets: ['Forex'], goal };
    const h = fixture({ preferences });
    const nodes = h.all();
    const firstStep = nodes.findIndex(n => n.props.accessibilityLabel === action);
    assert.ok(firstStep >= 0 && firstStep < nodes.indexOf(h.node('TradingChart')));
    h.press(action);
    assert.deepEqual(JSON.parse(JSON.stringify(h.calls.at(-1).route)), route);
    assert.equal(h.workspace.wallet.cash, 10000);
    h.press('Skip');
    assert.ok(!h.all().some(n => n.props.accessibilityLabel === action));
  }
});

test('search keyboard hides action buttons and never opens an order', () => {
  const h = fixture();
  h.press('Choose market, EUR/USD');
  h.keyboard(true);
  assert.ok(!h.all().some(node => ['Buy', 'Sell'].includes(node.props.accessibilityLabel)));
  h.input('Find a market', 'xauusd');
  h.press('Select XAU/USD');
  h.keyboard(false);
  assert.ok(h.all().some(node => node.props.accessibilityLabel === 'Buy'));
  assert.equal(h.node('OrderBottomSheet').props.direction, null);
  assert.equal(h.node('TradingChart').props.asset.symbol, 'XAU/USD');
});

test('watchlist filters, preference edits and favorites never silently replace a draft', () => {
  const h = fixture({ favorites: ['BTC/USD'] });
  h.press('Sell');
  const order = h.node('OrderBottomSheet').props;
  h.press('Choose market, EUR/USD');
  h.press('Watchlist (1)');
  h.press('Remove BTC/USD from watchlist');
  h.workspace.lastSymbol = 'GBP/USD';
  h.render();
  assert.equal(h.node('TradingChart').props.asset.symbol, 'EUR/USD');
  assert.equal(h.node('OrderBottomSheet').props.identity, order.identity);
  assert.equal(h.node('OrderBottomSheet').props.direction, 'sell');
  h.press('All markets');
  h.press('Select USD/JPY');
  assert.notEqual(h.node('OrderBottomSheet').props.identity, order.identity);
  assert.equal(h.workspace.lastSymbol, 'USD/JPY');
});

test('market search accepts aliases and identifies the selected instrument even while filtering', () => {
  const h = fixture();
  h.press('Choose market, EUR/USD');
  for (const [query, expected] of [['eurusd','EUR/USD'],[' EUR/USD ','EUR/USD'],['GBP-USD','GBP/USD'],['btc_usd','BTC/USD'],['XAUUSD','XAU/USD'],['Gold','XAU/USD'],['Bitcoin','BTC/USD'],['usdJpy','USD/JPY'],['ወርቅ','XAU/USD']]) {
    h.input('Find a market',query);
    const rows = h.all().filter(node => node.props.accessibilityLabel?.startsWith('Select '));
    assert.equal(rows.length,1,query);
    assert.equal(rows[0].props.accessibilityLabel,'Select '+expected);
    assert.equal(rows[0].props.accessibilityState.selected,expected==='EUR/USD');
  }
  h.input('Find a market','ETHUSD');
  assert.match(h.text(),/No matching markets/);
});

test('pending durable saves disable instrument and side changes, and tab focus reaches the order', () => {
  const h = fixture();
  const order = () => h.node('OrderBottomSheet').props;
  const switches = () => h.nodes('Pressable').filter(n => n.props.accessibilityRole === 'tab'
    || ['Choose market, EUR/USD', 'Buy', 'Sell'].includes(n.props.accessibilityLabel));
  assert.equal(switches().length, 10);
  order().onSaving(true);
  h.render();
  assert.ok(switches().every(node => node.props.disabled));
  h.focus(false);
  assert.equal(order().active, false);
  order().onSaving(false);
  h.focus(true);
  assert.equal(order().active, true);
  assert.ok(switches().every(node => !node.props.disabled));
});

test('Amharic market names, selection, pause and order directions share one practice quote', () => {
  const h = fixture();
  h.workspace.language = 'am';
  h.render();
  h.press('ገበያ ይምረጡ፣ EUR/USD');
  h.input('ገበያ ይፈልጉ', 'ወርቅ');
  assert.match(h.text(), /ወርቅ/);
  h.press('XAU/USD ይምረጡ');
  h.press('ይሽጡ');
  assert.equal(h.node('OrderBottomSheet').props.direction, 'sell');
  assert.equal(h.node('OrderBottomSheet').props.asset.symbol, 'XAU/USD');
  assert.equal(h.node('TradingChart').props.asset.price, h.node('OrderBottomSheet').props.asset.price);
  h.press('ስለ ልምምዱ');
  h.press('የልምምድ ገበያውን አቁም');
  assert.equal(h.node('TradingChart').props.external.clock.paused, true);
});

test('portrait charts keep original plot height above the market rail on common Android sizes and stay usable at 320dp', () => {
  const h = fixture();
  for (const [width, height] of [[320, 640], [360, 800], [390, 844], [412, 915]]) {
    h.resize(width, height);
    const plot = h.node('TradingChart').props;
    assert.equal(plot.fill, false);
    if (width < 390) assert.ok(h.nodes('Label').some(node => text(node).trim() === 'Simulated prices'));
    assert.ok(plot.plotHeight >= 192, 'Compact plots retain a touchable price area');
    assert.equal(plot.plotHeight, Math.max(192, Math.min(336, height - 576)));
  }
});

test('hydration pins a saved market and each quote renders once even as its direction changes', () => {
  const h = fixture({ loaded: false, reducedMotion: false });
  assert.equal(h.nodes('TradingChart').length, 0);
  h.workspace.loaded = true;
  h.workspace.lastSymbol = 'XAU/USD';
  h.render();
  assert.equal(h.node('TradingChart').props.asset.symbol, 'XAU/USD');
  h.workspace.lastSymbol = 'EUR/USD';
  const before = h.demoSubscriptions;
  const signs = new Set();
  for (let i = 0; i < 120; i++) {
    const previous = h.node('TradingChart').props.asset.price;
    h.tick();
    const asset = h.node('TradingChart').props.asset;
    signs.add(Math.sign(asset.price - previous));
    assert.equal(asset.symbol, 'XAU/USD');
  }
  assert.ok(signs.has(-1) && signs.has(1));
  assert.equal(h.demoSubscriptions - before, 120);
});
