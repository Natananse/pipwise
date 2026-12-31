const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, Error, require(name) {
    assert.ok(name in imports, name);
    return imports[name];
  } }, { filename: file });
  return module.exports;
}
const market = load('src/lib/market.ts');
const sim = load('src/lib/simulator.ts', { './market': market, './contracts': load('src/lib/contracts.ts') });
const analytics = load('src/lib/analytics.ts', { './simulator': sim });
const asset = { ...market.assets[0], price: 1.1 };
const order = wallet => sim.openOrder(wallet, asset, 'sell', 1000, undefined, undefined, { pricingSource: 'moving-demo-v1' });

function mount(wallet, view, section) {
  const slots = [], routes = [];
  let cursor = 0, focused = true;
  const listeners = new Set();
  const AppState = { currentState: 'active', addEventListener(event, callback) {
    assert.equal(event, 'change');
    listeners.add(callback);
    return { remove: () => listeners.delete(callback) };
  } };
  const react = {
    createElement: (type, props, ...children) =>
      typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useRef(initial) { return (slots[cursor++] ??= { current: initial }); },
    useLayoutEffect(effect, deps) {
      const index = cursor++, previous = slots[index];
      if (!previous || deps.some((value, i) => previous.deps[i] !== value)) {
        previous?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      }
    },
    useMemo(callback, deps) {
      const index = cursor++, previous = slots[index];
      if (!previous || deps.some((value, i) => previous.deps[i] !== value)) slots[index] = { deps, value: callback() };
      return slots[index].value;
    },
  };
  react.default = react;
  const router = {
    push: value => routes.push(value), navigate: value => routes.push(value), replace: value => routes.push(value),
    canGoBack: () => true, back: () => routes.push('back'),
  };
  const quotes = { [asset.symbol]: 1.09 };
  const workspace = { loaded: true, completed: [], wallet, close: async id => {
    workspace.wallet = sim.closePosition(workspace.wallet, id, quotes[asset.symbol]);
  } };
  const common = {
    react, 'expo-router': { router, useIsFocused: () => focused, useLocalSearchParams: () => ({ view, section }) },
    'react-native': { AppState, ScrollView: 'ScrollView', View: 'View', useWindowDimensions: () => ({ width: 320, height: 568 }) },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
  };
  const design = { AppButton: 'AppButton', Label: 'Label', Sheet: 'Sheet', ErrorState: 'ErrorState', Chip: 'Chip' };
  const context = { useWorkspace: () => workspace };
  const layout = load('src/lib/responsiveLayout.ts');
  const Portfolio = load('src/app/portfolio.tsx', {
    ...common, '../lib/theme': { useTheme: () => ({ colors: {} }), fonts: {} },
    '../lib/tradeLabels': require('./support/local.cjs').local()('src/lib/tradeLabels'),
    '../lib/market': market, '../lib/simulator': sim, '../lib/analytics': analytics,
    '../lib/navigation': load('src/lib/navigation.ts'), '../lib/responsiveLayout': layout,
    '../lib/workspace': context, '../lib/demoMarketProvider': { useDemoMarket: () => ({ quotes, ready: true }) },
    '../components/design': design, '../components/SegmentedControl': { SegmentedControl: 'Tabs' },
    '../components/TradeJournal': { TradeJournal: 'TradeJournal' }, '../components/ScreenSystemBars': {}, '../components/EquityCurve': {},
  }).default;
  const Progress = load('src/app/(tabs)/top.tsx', {
    '../../components/PracticeProgress': { PracticeProgress: 'PracticeProgress' },
    ...common, '../../lib/workspace': context, '../../lib/responsiveLayout': layout, '../../lib/lessons': { lessons: [] },
    '../../components/design': design, '../../components/reference': { referenceColors: {} },
  }).default;
  function nodes(node) {
    if (Array.isArray(node)) return node.flatMap(nodes);
    if (!node || typeof node !== 'object' || node.visible === false) return [];
    return [node, ...nodes(node.children)];
  }
  const render = (screen = Portfolio) => { cursor = 0; return nodes(screen()); };
  const action = (label, screen) => render(screen).find(n => n.label === label).onPress;
  return {
    routes, router, render, action, workspace, quotes, Progress, listeners,
    focus(value) { focused = value; render(); },
    appState(value) { AppState.currentState = value; for (const listener of listeners) listener(value); render(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
}

test('closing preview follows the quote and applies exactly the shown fees on confirmation', async () => {
  const h = mount(order(sim.initialWallet));
  h.action('Close position')();
  const preview = () => h.render().find(n => n.type === 'Sheet').children.flatMap(n => n.children)
    .filter(n => n?.type === 'Label').map(n => n.children.join('')).join(' ');
  assert.match(preview(), /Estimated net P&L \+\$9\.56/);
  h.quotes[asset.symbol] = 1.11;
  assert.match(preview(), /Estimated net P&L −\$10\.44/);
  const confirm = h.action('Confirm close');
  await Promise.all([confirm(), confirm()]);
  assert.equal(h.workspace.wallet.history.length, 1);
  assert.equal(h.render().some(n => n.type === 'Sheet'), false);
  assert.equal(h.render().find(n => n.type === 'TradeJournal').reviewId, h.workspace.wallet.history[0].id);
  assert.equal(market.money(h.workspace.wallet.history[0].pnl), '−$10.44');
  h.render().find(n => n.type === 'Tabs').onChange('Trade history');
  const row = h.render().find(n => n.type === 'Label' && n.children[0] === 'Exit ');
  assert.equal(row.children.join(''), 'Exit 1.11000 · Fees $0.44');
});

test('portfolio distinguishes entry margin from exposure and labels automatic risk on open and closed trades', () => {
  const opened = sim.openOrder(sim.initialWallet, asset, 'buy', 10000, 1.08, undefined, {
    pricingSource: 'moving-demo-v1', leverage: 10, lots: 0.10, automaticExits: true, quotes: {},
  });
  const h = mount(opened);
  const labels = () => h.render().filter(n => n.type === 'Label').map(n => n.children.join('')).join(' ');
  assert.match(labels(), /0.1 lots · 10000 units · 1:10/);
  assert.match(labels(), /Entry margin \$1,100\.00 · Entry exposure \$11,000\.00/);
  assert.match(labels(), /Free margin \$8,797\.80/);
  assert.match(labels(), /first simulated quote/);
  assert.doesNotMatch(labels(), /Targets are reminders/);
  h.quotes[asset.symbol] = 0.2;
  assert.match(labels(), /Margin warning/);
  const closed = sim.closePosition(opened, opened.positions[0].id, 1.079);
  closed.history[0].exitReason = 'stop-loss';
  const history = mount(closed,'history');
  assert.ok(history.render().some(n => n.type === 'Label' && n.children.includes('Automatic stop loss')));
});

test('history and winners links open the right view, Back restores origin and direct links have a fallback', () => {
  const opened = order(sim.initialWallet);
  const closed = sim.closePosition(opened, opened.positions[0].id, 1.09);
  const home = mount(closed);
  home.action('Review portfolio', home.Progress)();
  const history = mount(closed, home.routes.at(-1).params.view);
  assert.equal(history.render().find(n => n.type === 'Tabs').value, 'Trade history');
  assert.equal(history.render().find(n => n.type === 'Chip' && n.selected).label, 'All trades');
  const filtered = mount(closed, 'winners');
  assert.equal(filtered.render().find(n => n.type === 'Chip' && n.selected).label, 'Winners');
  filtered.action('Back')();
  filtered.router.canGoBack = () => false;
  filtered.action('Back')();
  assert.deepEqual(filtered.routes, ['back', '/practice']);
});

test('journal links and individual history entries open local review without a new fill', () => {
  const opened = order(sim.initialWallet);
  const closed = sim.closePosition(opened, opened.positions[0].id, 1.09);
  const journal = mount(closed, undefined, 'journal');
  assert.equal(journal.render().find(n => n.type === 'Tabs').value, 'Journal');
  assert.equal(journal.render().find(n => n.type === 'TradeJournal').reviewId, null);
  const h = mount(closed, 'history');
  h.action('Explain my trade')();
  assert.equal(h.render().find(n => n.type === 'TradeJournal').reviewId, opened.positions[0].id);
  assert.equal(h.workspace.wallet, closed);
});

test('a missing mark leaves actual Portfolio cash visible and blocks closing until the quote returns', () => {
  const h = mount(order(sim.initialWallet));
  const labels = () => h.render().filter(n=>n.type==='Label').map(n=>n.children.join('')).join(' ');
  for (const quote of [0,NaN,undefined,Infinity,-1]) {
    h.quotes[asset.symbol] = quote;
    assert.match(labels(),/Price unavailable/);
    assert.match(labels(),/\$8,899\.78/);
    assert.doesNotMatch(labels(),/NaN|Infinity|Mark 1.08472/);
    assert.equal(h.render().find(n => n.label==='Close position').disabled,true);
  }
  h.quotes[asset.symbol] = 1.1;
  assert.doesNotMatch(labels(),/Price unavailable/);
  assert.match(labels(),/Mark 1.10000/);
  h.action('Close position')();
  delete h.quotes[asset.symbol];
  assert.equal(h.render().some(n=>n.label==='Confirm close'),false);
  assert.match(labels(),/Wait for a valid simulated quote/);
  assert.equal(h.workspace.wallet.positions.length,1);
});

test('a dismissed, superseded or interrupted close review cannot close a practice position', async () => {
  for (const reason of ['dismiss', 'cancel', 'background', 'blur', 'missingQuote', 'unmount']) {
    const h = mount(order(sim.initialWallet));
    const close = h.workspace.close;
    let calls = 0;
    h.workspace.close = id => { calls++; return close(id); };
    h.action('Close position')();
    const stale = h.action('Confirm close');
    assert.equal(h.listeners.size, 1);
    if (reason === 'dismiss') h.render().find(n => n.type === 'Sheet').onClose();
    if (reason === 'cancel') h.action('Keep position open')();
    if (reason === 'background') { h.appState('background'); h.appState('active'); }
    if (reason === 'blur') { h.focus(false); h.focus(true); }
    if (reason === 'missingQuote') { delete h.quotes[asset.symbol]; h.render(); }
    if (reason === 'unmount') h.unmount();
    await stale();
    assert.equal(calls, 0, reason);
    if (reason === 'missingQuote') {
      h.quotes[asset.symbol] = 1.09;
      const fresh = h.action('Confirm close');
      await stale();
      assert.equal(calls, 0);
      await fresh();
      assert.equal(calls, 1);
    }
    if (reason !== 'unmount' && reason !== 'missingQuote') {
      assert.ok(!h.render().some(n => n.type === 'Sheet'));
      assert.equal(h.listeners.size, 0);
      h.action('Close position')();
      const confirm = h.action('Confirm close');
      await stale();
      assert.equal(calls, 0, reason);
      await confirm();
      await confirm();
      assert.equal(calls, 1, reason);
      assert.equal(h.workspace.wallet.history.length, 1);
    }
  }
});

test('Amharic close shows the same amounts and allows cancellation before confirmation', async () => {
  const h = mount(order(sim.initialWallet));
  h.workspace.language = 'am';
  assert.equal(h.render().find(n => n.type === 'Tabs').labels['Open positions'], 'ክፍት ግብይቶች');
  h.action('ግብይቱን ዝጋ')();
  const labels = h.render().filter(node => node.type === 'Label').map(node => node.children.join('')).join(' ');
  assert.match(labels, /የተጣራ ትርፍና ኪሳራ ግምት \+\$9\.56/);
  h.action('ክፍት ይቆይ')();
  assert.equal(h.workspace.wallet.positions.length, 1);
  h.action('ግብይቱን ዝጋ')();
  await h.action('መዝጋቱን ያረጋግጡ')();
  assert.equal(h.workspace.wallet.history.length, 1);
  assert.equal(market.money(h.workspace.wallet.history[0].pnl), '$9.56');
});

test('translated segmented controls expose Ethiopic labels and preserve the route values', () => {
  const react = { createElement: (type, props, ...children) => ({ type, ...props, children }) };
  const { SegmentedControl } = load('src/components/SegmentedControl.tsx', {
    react, 'react-native': { View: 'View', Pressable: 'Pressable', Text: 'Text' },
    '../lib/theme': { useTheme: () => ({ colors: {} }), fonts: { ethiopic: 'Ethiopic', bold: 'Bold' } },
  });
  let selected;
  const tree = SegmentedControl({ options: ['Open positions', 'Journal'], value: 'Journal',
    labels: { Journal: 'ማስታወሻ' }, onChange: value => { selected = value; } });
  const [open, journal] = tree.children[0];
  assert.equal(open.accessibilityLabel, 'Open positions');
  assert.equal(journal.accessibilityLabel, 'ማስታወሻ');
  assert.equal(journal.children[0].style.fontFamily, 'Ethiopic');
  assert.equal(journal.accessibilityState.selected, true);
  assert.ok(journal.style({ pressed: false }).minHeight >= 48);
  journal.onPress();
  assert.equal(selected, 'Journal');
});
