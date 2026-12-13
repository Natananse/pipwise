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
const sim = load('src/lib/simulator.ts', { './market': market });
const analytics = load('src/lib/analytics.ts', { './simulator': sim });
const asset = { ...market.assets[0], price: 1.1 };
const order = wallet => sim.openOrder(wallet, asset, 'sell', 1000, undefined, undefined, { pricingSource: 'moving-demo-v1' });

function mount(wallet, view, section) {
  const slots = [], routes = [];
  let cursor = 0;
  const react = {
    createElement: (type, props, ...children) =>
      typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useRef(initial) { return (slots[cursor++] ??= { current: initial }); },
    useMemo: callback => callback(),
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
    react, 'expo-router': { router, useLocalSearchParams: () => ({ view, section }) },
    'react-native': { ScrollView: 'ScrollView', View: 'View', useWindowDimensions: () => ({ width: 320, height: 568 }) },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
  };
  const design = { AppButton: 'AppButton', Label: 'Label', Sheet: 'Sheet', ErrorState: 'ErrorState', Chip: 'Chip' };
  const context = { useWorkspace: () => workspace };
  const layout = load('src/lib/responsiveLayout.ts');
  const Portfolio = load('src/app/portfolio.tsx', {
    ...common, '../lib/theme': { useTheme: () => ({ colors: {} }), fonts: {} },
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
  return { routes, router, render, action, workspace, quotes, Progress };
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
