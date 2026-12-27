const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, { module, exports: module.exports, Date, Math, Number, Error, Promise, require(name) {
    assert.ok(name in imports, `Unexpected import ${name}`); return imports[name];
  } });
  return module.exports;
}
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== 'object') return [];
  if (typeof node.type === 'function') return nodes(node.type(node.props));
  return [node, ...nodes(node.props.children)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join(' ');
  if (!node || typeof node === 'boolean') return '';
  if (typeof node !== 'object') return String(node);
  return text(typeof node.type === 'function' ? node.type(node.props) : node.props.children);
}

function fixture() {
  const market = load('src/lib/market.ts');
  const simulator = load('src/lib/simulator.ts', { './market': market });
  const risk = load('src/lib/orderRisk.ts', { './market': market, './simulator': simulator });
  const slots = [], orders = [], focusOffsets = [];
  let cursor = 0, tree, closed = 0, blurred = 0;
  let asset = { ...market.assets[0] };
  const quotes = {};
  const workspace = { wallet: { cash: 10000, positions: [], history: [] }, trade(_asset, direction, quantity, sl, tp, entryPlan) {
    orders.push({ direction, quantity, sl, tp });
    workspace.wallet = simulator.openOrder(workspace.wallet, asset, direction, quantity, sl, tp, { pricingSource: 'moving-demo-v1', entryPlan });
    return workspace.wallet.positions[0];
  } };
  const react = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) { return { type, props: { ...props, children } }; },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useRef(initial) { const index = cursor++; return (slots[index] ??= { current: initial }); },
  };
  react.default = react;
  const { OrderBottomSheet } = load('src/components/OrderBottomSheet.tsx', {
    react, 'react-native': { View: 'View' }, '../lib/market': market, '../lib/simulator': simulator,
    '../lib/demoMarketProvider': { useDemoMarket: () => ({ quotes, snapshot: { asOf: Date.UTC(2026, 10, 8) }, ready: true }) },
    '../lib/workspace': { useWorkspace: () => workspace },
    '../lib/theme': { useTheme: () => ({ colors: { sheetUp: '#18754D' } }) },
    './CashExplainer': { CashExplainer: 'CashExplainer' }, '../lib/orderRisk': risk, './RiskRing': { RiskRing: 'RiskRing' },
    './design': Object.fromEntries(['AppButton', 'AppInput', 'Badge', 'ErrorState', 'GlassCard', 'Icon', 'Label', 'Row', 'Sheet'].map(name => [name, name])),
  });
  const props = { embedded: true, direction: 'buy', onClose: () => { closed++; }, onInputFocus: offset => focusOffsets.push(offset), onInputBlur: () => { blurred++; } };
  function render(width = 390, height = 844, fullscreen = false) {
    cursor = 0;
    // The production route changes this pane's layout/display, retaining its child.
    tree = { type: 'View', props: { style: { width, height, display: fullscreen ? 'none' : 'flex' }, children: OrderBottomSheet({ ...props, asset }) } };
    return tree;
  }
  render();
  const field = label => nodes(tree).find(node => node.type === 'AppInput' && node.props.label === label);
  return {
    render, orders, focusOffsets, workspace, field, quotes,
    symbol(symbol) { asset = { ...asset, symbol }; render(); },
    side(direction) { props.direction = direction; render(); },
    get blurred() { return blurred; }, get closed() { return closed; },
    text: () => text(tree), all: () => nodes(tree),
    input(label, value) { field(label).props.onChangeText(value); render(); },
    press(label) { const button = nodes(tree).find(node => node.type === 'AppButton' && node.props.label === label); assert.ok(button, label); const done = button.props.onPress(); render(); return done; },
    quote(price) { asset = { ...asset, price }; render(); },
  };
}

test('actual embedded order keeps quantity, SL/TP and review through repeated rotation/fullscreen without executing', async () => {
  const h = fixture();
  assert.match(h.text(), /These targets are reminders. Close the trade yourself in Portfolio/);
  h.input('Quantity (units)', '100');
  h.input('Stop loss (optional)', '1.08');
  h.input('Take profit (optional)', '1.10');
  for (let cycle = 0; cycle < 3; cycle++) {
    h.render(760, 390); h.render(760, 390, true); h.render(390, 844, true); h.render(390, 844);
    assert.equal(h.field('Quantity (units)').props.value, '100');
    assert.equal(h.field('Stop loss (optional)').props.value, '1.08');
    assert.equal(h.field('Take profit (optional)').props.value, '1.10');
    assert.equal(h.orders.length, 0);
  }
  h.press('Review order');
  assert.equal(h.orders.length, 0);
  for (let cycle = 0; cycle < 3; cycle++) {
    h.render(760, 390); h.render(760, 390, true); h.render(390, 844);
    assert.match(h.text(), /Review your order/);
    assert.match(h.text(), /100\s*units/);
    assert.match(h.text(), /1\.08/);
    assert.match(h.text(), /1\.10/);
    assert.equal(h.orders.length, 0);
  }
  h.quote(1.085);
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 1);
  const position = h.workspace.wallet.positions[0];
  assert.equal(position.entry, 1.085, 'Confirmation must retain the current-quote simulator contract');
  assert.equal(position.quantity, 100);
  assert.equal(position.stopLoss, 1.08);
  assert.equal(position.takeProfit, 1.10);
  assert.equal(position.direction, 'buy');
  h.render(760, 390); h.render(390, 844);
  assert.equal(h.orders.length, 1, 'A filled order must not execute again on layout changes');
  assert.match(h.text(), /Filled at/);
});

test('actual order fields report their measured offsets for keyboard scrolling and blur keeps drafts', () => {
  const h = fixture();
  h.input('Quantity (units)', '12.5');
  for (const [label, offset] of [['Quantity (units)', 120], ['Stop loss (optional)', 300], ['Take profit (optional)', 420]]) {
    const wrapper = h.all().find(node => node.type === 'View' && node.props.onLayout && nodes(node).some(child => child.type === 'AppInput' && child.props.label === label));
    assert.ok(wrapper, label);
    wrapper.props.onLayout({ nativeEvent: { layout: { y: offset } } });
    h.field(label).props.onFocus();
    assert.equal(h.focusOffsets.at(-1), offset);
    h.field(label).props.onBlur();
  }
  assert.equal(h.blurred, 3);
  assert.equal(h.field('Quantity (units)').props.value, '12.5');
  assert.equal(h.closed, 0);
  assert.equal(h.orders.length, 0);
});

test('changing side needs a fresh review, preserves size and revalidates the stop against the current price', async () => {
  const h = fixture();
  h.input('Quantity (units)', '10,5');
  h.input('Stop loss (optional)', '1.08');
  h.press('Review order');
  assert.match(h.text(), /Review your order/);
  h.side('sell');
  assert.equal(h.field('Quantity (units)').props.value, '10,5');
  h.press('Review order');
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /Stop loss/);
  h.input('Stop loss (optional)', '1.09');
  h.press('Review order');
  h.quote(1.091);
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 0);
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /Stop loss/);
  h.input('Stop loss (optional)', '1.095');
  h.press('Review order');
  await h.press('Confirm virtual order');
  assert.equal(h.orders[0].quantity, 10.5);
  assert.equal(h.orders[0].direction, 'sell');
});

test('two rapid confirms place one order and show a receipt only after storage succeeds', async () => {
  const h = fixture();
  h.input('Quantity (units)', '50');
  h.press('Review order');
  const save = Promise.withResolvers();
  const trade = h.workspace.trade;
  h.workspace.trade = (...args) => {
    const position = trade(...args);
    return save.promise.then(() => position);
  };
  h.render();
  const confirm = h.all().find(n => n.props.label === 'Confirm virtual order').props.onPress;
  const pending = [confirm(), confirm()];
  h.render();
  assert.equal(h.orders.length, 1);
  assert.doesNotMatch(h.text(), /Filled at/);
  save.resolve();
  await Promise.all(pending);
  h.render();
  assert.match(h.text(), /Filled at/);
  assert.equal(h.workspace.wallet.positions.length, 1);
  assert.ok(Math.abs(h.workspace.wallet.cash - (10000 - 1.08472 * 50 * 1.0002)) < 1e-9);
});

test('risk includes live open results and uses pre-order equity while size shortcuts use free cash', () => {
  const h = fixture();
  h.workspace.wallet = {
    cash: 2000, history: [],
    positions: [{ symbol: 'BTC/USD', entry: 70000, direction: 'sell', quantity: 0.1, fee: 1.4, pricingSource: 'moving-demo-v1' }],
  };
  h.quotes['BTC/USD'] = 69000;
  h.render();
  h.press('50% funds');
  const units = Number(h.field('Quantity (units)').props.value);
  const cost = units * 1.08472 * 1.0002;
  assert.ok(cost <= 1000 && cost > 999.99);
  h.input('Stop loss (optional)', '1.05');
  const risk = h.all().find(n => n.type === 'RiskRing').props.risk;
  assert.ok(Math.abs(risk.percent - risk.amount / 9100 * 100) < 1e-9);
});

test('malformed sizes never reach review and storage failures leave a retryable draft', async () => {
  const h = fixture();
  for (const input of ['0x2a', '1,234.5', '1e2', 'Infinity', '0', '  ']) {
    h.input('Quantity (units)', input);
    h.press('Review order');
    assert.doesNotMatch(h.text(), /Review your order/);
  }
  h.input('Quantity (units)', '100');
  h.press('Review order');
  const trade = h.workspace.trade;
  h.workspace.trade = async () => { throw new Error('Unable to save'); };
  h.render();
  await h.press('Confirm virtual order');
  h.render();
  assert.equal(h.field('Quantity (units)').props.value, '100');
  assert.equal(h.all().find(n => n.type === 'ErrorState').props.message, 'Unable to save');
  h.workspace.trade = trade;
  h.press('Review order');
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 1);
});

test('a new symbol invalidates approval even when the order component stays mounted', () => {
  const h = fixture();
  h.input('Quantity (units)', '100');
  h.press('Review order');
  assert.match(h.text(), /Review your order/);
  h.symbol('GBP/USD');
  assert.doesNotMatch(h.text(), /Review your order/);
  h.press('Review order');
  assert.equal(h.orders.length, 0);
});

test('optional entry plan stays separate from execution and is frozen at the reviewed order size', async () => {
  const h = fixture();
  h.input('Quantity (units)', '1000');
  h.press('Add a plan (optional)');
  h.input('Why this trade?', 'My test');
  h.input('Planned exit', 'After three bars');
  h.input('Planned loss limit (USD)', '0');
  await h.press('Review order');
  assert.doesNotMatch(h.text(), /Review your order/);
  h.input('Planned loss limit (USD)', '4,25');
  await h.press('Review order');
  assert.match(h.text(), /After three bars/);
  h.press('Edit order');
  h.input('Quantity (units)', '500');
  await h.press('Review order');
  await h.press('Confirm virtual order');
  assert.deepEqual(JSON.parse(JSON.stringify(h.workspace.wallet.positions[0].entryPlan)),
    { reason: 'My test', plannedExit: 'After three bars', quantity: 500, lossLimit: 4.25 });
  h.render();
  assert.ok(h.all().some(n => n.type === 'CashExplainer'));
});
