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

function fixture({ experience = '', language = 'en', calculator = false } = {}) {
  const market = load('src/lib/market.ts');
  const contracts = load('src/lib/contracts.ts');
  const numbers = load('src/lib/practiceNumber.ts');
  const labels = load('src/lib/tradeLabels.ts', { './contracts': contracts, './practiceNumber': numbers });
  const simulator = load('src/lib/simulator.ts', { './market': market, './contracts': contracts });
  const risk = load('src/lib/orderRisk.ts', { './market': market, './simulator': simulator, './contracts': contracts });
  const slots = [], orders = [];
  let cursor = 0, tree, closed = 0;
  let asset = { ...market.assets[0] };
  const quotes = {};
  const listeners = new Set(), saving = [];
  const AppState = {
    currentState: 'active',
    addEventListener(event, callback) {
      assert.equal(event, 'change');
      listeners.add(callback);
      return { remove: () => listeners.delete(callback) };
    },
  };
  const workspace = { preferences: { experience }, language, wallet: { cash: 10000, positions: [], history: [] }, trade(_asset, direction, quantity, sl, tp, entryPlan, settings) {
    orders.push({ direction, quantity, sl, tp, ...settings });
    workspace.wallet = simulator.openOrder(workspace.wallet, asset, direction, quantity, sl, tp, { pricingSource: 'moving-demo-v1', entryPlan, quotes, ...settings });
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
    useLayoutEffect(effect, deps) {
      const index = cursor++, previous = slots[index];
      if (!previous || deps.some((value, i) => previous.deps[i] !== value)) {
        previous?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      }
    },
  };
  react.default = react;
  const common = {
    react, 'react-native': { View: 'View', Pressable: 'Pressable', AppState }, '../lib/market': market, '../lib/simulator': simulator,
    '../lib/contracts': contracts, '../lib/tradeLabels': labels, '../lib/practiceNumber': numbers, '../lib/orderRisk': risk,
    './design': Object.fromEntries(['AppButton', 'AppInput', 'Chip', 'IconButton', 'Badge', 'ErrorState', 'GlassCard', 'Icon', 'Label', 'Row', 'Sheet'].map(name => [name, name])),
  };
  common['./LotControls'] = load('src/components/LotControls.tsx', common);
  const { PositionCalculator } = load('src/components/PositionCalculator.tsx', common);
  const { OrderBottomSheet } = load('src/components/OrderBottomSheet.tsx', {
    ...common, '../lib/haptics': { lightHaptic() {} },
    '../lib/demoMarketProvider': { useDemoMarket: () => ({ quotes, snapshot: { asOf: Date.UTC(2026, 10, 8) }, ready: true }) },
    '../lib/workspace': { useWorkspace: () => workspace },
    '../lib/theme': { useTheme: () => ({ colors: { sheetUp: '#18754D' } }) },
    './CashExplainer': { CashExplainer: 'CashExplainer' }, './RiskRing': { RiskRing: 'RiskRing' },
  });
  const props = { active: true, onSaving: value => saving.push(value), onPortfolio() {}, direction: 'buy', onClose: () => { closed++; } };
  function render(width = 390, height = 844, fullscreen = false) {
    cursor = 0;
    // The production route changes this pane's layout/display, retaining its child.
    tree = { type: 'View', props: { style: { width, height, display: fullscreen ? 'none' : 'flex' }, children: calculator ? PositionCalculator({ asset, am: language === 'am', freeMargin: workspace.wallet.cash, onClose: props.onClose }) : OrderBottomSheet({ ...props, asset }) } };
    return tree;
  }
  render();
  const field = label => nodes(tree).find(node => node.type === 'AppInput' && node.props.label === label);
  return {
    render, orders, workspace, field, quotes, listeners, saving,
    focus(value) { props.active = value; render(); },
    appState(value) { AppState.currentState = value; for (const listener of listeners) listener(value); render(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
    symbol(symbol) { asset = { ...asset, symbol }; render(); },
    side(direction) { props.direction = direction; render(); },
    get closed() { return closed; },
    text: () => text(tree), all: () => nodes(tree),
    input(label, value) { field(label).props.onChangeText(value); render(); },
    press(label) { const button = nodes(tree).find(node => node.props.onPress && (node.props.label ?? node.props.accessibilityLabel) === label); assert.ok(button, label); const done = button.props.onPress(); render(); return done; },
    quote(price) { asset = { ...asset, price }; render(); },
  };
}

test('order sheet keeps lots, SL/TP and review through repeated rotation/fullscreen without executing', async () => {
  const h = fixture();
  assert.match(h.text(), /Targets are reminders. Close manually in Portfolio/);
  h.input('Lot size', '0.01');
  h.input('Stop loss (optional)', '1.08');
  h.input('Take profit (optional)', '1.10');
  for (let cycle = 0; cycle < 3; cycle++) {
    h.render(760, 390); h.render(760, 390, true); h.render(390, 844, true); h.render(390, 844);
    assert.equal(h.field('Lot size').props.value, '0.01');
    assert.equal(h.field('Stop loss (optional)').props.value, '1.08');
    assert.equal(h.field('Take profit (optional)').props.value, '1.10');
    assert.equal(h.orders.length, 0);
  }
  h.press('Review order');
  assert.equal(h.orders.length, 0);
  for (let cycle = 0; cycle < 3; cycle++) {
    h.render(760, 390); h.render(760, 390, true); h.render(390, 844);
    assert.match(h.text(), /Review your order/);
    assert.match(h.text(), /1000\s*units/);
    assert.match(h.text(), /1\.08/);
    assert.match(h.text(), /1\.10/);
    assert.equal(h.orders.length, 0);
  }
  h.quote(1.085);
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 1);
  assert.deepEqual(h.saving, [true, false]);
  const position = h.workspace.wallet.positions[0];
  assert.equal(position.entry, 1.085, 'Confirmation must retain the current-quote simulator contract');
  assert.equal(position.quantity, 1000);
  assert.equal(position.stopLoss, 1.08);
  assert.equal(position.takeProfit, 1.10);
  assert.equal(position.direction, 'buy');
  h.render(760, 390); h.render(390, 844);
  assert.equal(h.orders.length, 1, 'A filled order must not execute again on layout changes');
  assert.match(h.text(), /Filled at/);
});

test('the modal scroll resets for review, editing restores the lot draft and there is no preselected side', () => {
  const h = fixture();
  h.side(null);
  assert.equal(h.all().some(node => node.type === 'Sheet'), false);
  h.side('sell');
  const sheet = () => h.all().find(node => node.type === 'Sheet').props;
  assert.equal(sheet().scrollKey, 'draft');
  h.input('Lot size', '0.05');
  assert.equal(h.field('Lot size').props.keyboardType, 'decimal-pad');
  h.press('Review order');
  assert.equal(sheet().scrollKey, 'review');
  h.press('Edit order');
  assert.equal(sheet().scrollKey, 'draft');
  assert.equal(h.field('Lot size').props.value, '0.05');
  assert.equal(h.closed, 0);
  assert.equal(h.orders.length, 0);
});

test('changing side needs a fresh review, preserves size and revalidates the stop against the current price', async () => {
  const h = fixture();
  h.input('Lot size', '0,02');
  h.input('Stop loss (optional)', '1.08');
  h.press('Review order');
  assert.match(h.text(), /Review your order/);
  h.side('sell');
  assert.equal(h.field('Lot size').props.value, '0,02');
  h.press('Review order');
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /Stop loss/);
  h.input('Stop loss (optional)', '1.09');
  h.press('Review order');
  h.quote(1.091);
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 0);
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /Stop loss/);
  assert.equal(h.all().find(node => node.props.label === 'Confirm virtual order').props.disabled, true);
  h.press('Edit order');
  h.input('Stop loss (optional)', '1.095');
  h.press('Review order');
  await h.press('Confirm virtual order');
  assert.equal(h.orders[0].quantity, 2000);
  assert.equal(h.orders[0].direction, 'sell');
});

test('two rapid confirms place one order and show a receipt only after storage succeeds', async () => {
  const h = fixture();
  h.input('Lot size', '0.01');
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
  assert.deepEqual(h.saving, [true]);
  assert.equal(h.orders.length, 1);
  assert.doesNotMatch(h.text(), /Filled at/);
  save.resolve();
  await Promise.all(pending);
  h.render();
  assert.match(h.text(), /Filled at/);
  assert.deepEqual(h.saving, [true, false]);
  assert.equal(h.workspace.wallet.positions.length, 1);
  assert.ok(Math.abs(h.workspace.wallet.cash - (10000 - 1.08472 * 1000 * 1.0002)) < 1e-9);
});

test('risk includes live open results and uses pre-order equity and validates against free margin', () => {
  const h = fixture();
  h.workspace.wallet = {
    cash: 2000, history: [],
    positions: [{ symbol: 'BTC/USD', entry: 70000, direction: 'sell', quantity: 0.1, fee: 1.4, pricingSource: 'moving-demo-v1' }],
  };
  h.quotes['BTC/USD'] = 69000;
  h.render();
  h.press('0.05');
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /Insufficient free margin/);
  h.press('0.01');
  assert.match(h.text(), /Free margin\s+\$2,100\.00/);
  h.input('Stop loss (optional)', '1.05');
  const risk = h.all().find(n => n.type === 'RiskRing').props.risk;
  assert.ok(Math.abs(risk.percent - risk.amount / 9100 * 100) < 1e-9);
});

test('malformed sizes never reach review and storage failures leave a retryable draft', async () => {
  const h = fixture();
  for (const input of ['0x2a', '1,234.5', '1e2', 'Infinity', '0', '  ', '0.005', '0.015']) {
    h.input('Lot size', input);
    h.press('Review order');
    assert.doesNotMatch(h.text(), /Review your order/);
  }
  h.input('Lot size', '0.01');
  h.press('Review order');
  const trade = h.workspace.trade;
  h.workspace.trade = async () => { throw new Error('Unable to save'); };
  h.render();
  await h.press('Confirm virtual order');
  h.render();
  assert.equal(h.field('Lot size').props.value, '0.01');
  assert.equal(h.all().find(n => n.type === 'ErrorState').props.message, 'Unable to save');
  h.workspace.trade = trade;
  h.press('Review order');
  await h.press('Confirm virtual order');
  assert.equal(h.orders.length, 1);
});

test('a new symbol invalidates approval even when the order component stays mounted', () => {
  const h = fixture();
  h.input('Lot size', '0.01');
  h.press('Review order');
  assert.match(h.text(), /Review your order/);
  h.symbol('GBP/USD');
  assert.doesNotMatch(h.text(), /Review your order/);
  h.press('Review order');
  assert.equal(h.orders.length, 0);
});

test('optional entry plan stays separate from execution and is frozen at the reviewed order size', async () => {
  const h = fixture();
  h.input('Lot size', '0.01');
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
  h.input('Lot size', '0,02');
  await h.press('Review order');
  await h.press('Confirm virtual order');
  assert.deepEqual(JSON.parse(JSON.stringify(h.workspace.wallet.positions[0].entryPlan)),
    { reason: 'My test', plannedExit: 'After three bars', quantity: 2000, lossLimit: 4.25 });
  h.render();
  assert.ok(h.all().some(n => n.type === 'CashExplainer'));
});

test('rejected review callbacks stay invalid after returning to the same market, draft, wallet or screen', async () => {
  for (const reason of ['side', 'symbol', 'edit', 'wallet', 'tab', 'background', 'unmount']) {
    const h = fixture();
    h.input('Lot size', '0.01');
    h.press('Review order');
    const confirm = h.all().find(n => n.props.label === 'Confirm virtual order').props.onPress;
    assert.equal(h.listeners.size, 1);
    if (reason === 'side') { h.side('sell'); h.side('buy'); }
    if (reason === 'symbol') { h.symbol('BTC/USD'); h.symbol('EUR/USD'); }
    if (reason === 'edit') h.press('Edit order');
    if (reason === 'wallet') { h.workspace.wallet = { ...h.workspace.wallet, cash: 9999 }; h.render(); }
    if (reason === 'tab') { h.focus(false); h.focus(true); }
    if (reason === 'background') { h.appState('background'); h.appState('active'); }
    if (reason === 'unmount') h.unmount();
    assert.equal(h.listeners.size, 0, reason);
    if (reason !== 'unmount') {
      assert.equal(h.field('Lot size').props.value, '0.01');
      h.press('Review order');
    }
    await confirm();
    assert.equal(h.orders.length, 0, reason);
    if (reason !== 'unmount') {
      await h.press('Confirm virtual order');
      assert.equal(h.orders.length, 1, reason);
    }
  }
});

test('beginners see size, price and both fees first, hidden targets remain visible at review', async () => {
  const h = fixture({ experience: 'Complete beginner' });
  assert.equal(h.field('Stop loss (optional)'), undefined);
  assert.match(h.text(), /Current simulated price\s+1\.08472 USD/);
  h.input('Lot size', '0.01');
  assert.match(h.text(), /Entry fee · 0\.02%\s+\$0\.22/);
  assert.match(h.text(), /Estimated exit fee\s+\$0\.22/);
  h.press('Targets and plan (optional)');
  h.input('Stop loss (optional)', '1.07');
  h.press('Hide targets and plan');
  assert.match(h.text(), /Stop loss 1\.07/);
  h.press('Review order');
  assert.match(h.text(), /Free margin after entry\s+\$8,915\.06/);
  assert.match(h.text(), /Stop loss 1\.07/);
  await h.press('Confirm virtual order');
  assert.equal(h.orders[0].sl, 1.07);
  h.render();
  assert.ok(h.all().some(node => node.props.label === 'View open position'));
  h.workspace.wallet = { ...h.workspace.wallet, positions: [] };
  h.render();
  assert.ok(!h.all().some(node => node.props.label === 'View open position'));
});

test('Amharic order validation, review and receipt retain the same execution path', async () => {
  const h = fixture({ language: 'am', experience: 'Complete beginner' });
  h.input('የሎት መጠን', '-5');
  await h.press('ትዕዛዝዎን ይመርምሩ');
  assert.match(h.all().find(node => node.type === 'ErrorState').props.message, /ዝቅተኛ/);
  h.input('የሎት መጠን', '0.01');
  h.press('ትዕዛዝዎን ይመርምሩ');
  assert.match(h.text(), /የመዝጊያ ክፍያ ግምት/);
  assert.equal(h.orders.length, 0);
  await h.press('የልምምድ ትዕዛዙን ያረጋግጡ');
  h.render();
  assert.match(h.text(), /ትዕዛዝዎ ተቀምጧል/);
  assert.equal(h.orders[0].quantity, 1000);
});

test('0.10 EUR/USD lots at 1.10000 shows the same exposure and fee at two leverage levels', async () => {
  for (const [factor, margin, free] of [[10, '$1,100.00', '$8,897.80'], [20, '$550.00', '$9,447.80']]) {
    const h = fixture();
    h.quote(1.1);
    h.press('0.10');
    assert.equal(h.all().find(n => n.props.label === 'Review order').props.disabled, true);
    h.press('1:' + factor);
    h.press('Review order');
    const review = h.text().replace(/\s+/g, ' ');
    assert.ok(review.includes('Exposure $11,000.00'));
    assert.ok(review.includes('Required margin ' + margin));
    assert.ok(review.includes('Entry fee · 0.02% $2.20'));
    assert.ok(review.includes('Free margin after entry ' + free));
    await h.press('Confirm virtual order');
    assert.equal(h.workspace.wallet.positions[0].automaticExits, false);
    assert.equal(h.workspace.wallet.positions[0].entryMargin, 11000 / factor);
  }
});

test('lot controls, leverage and automatic exits affect only a confirmed virtual order', async () => {
  const h = fixture();
  assert.equal(h.field('Lot size').props.value, '0.01');
  assert.equal(h.all().find(n => n.props.label === '1:1').props.selected, true);
  h.press('Increase lot size');
  assert.equal(h.field('Lot size').props.value, '0.02');
  h.press('Decrease lot size');
  h.press('1.00');
  h.press('1:20');
  assert.match(h.text(), /Required margin\s+\$5,423\.60/);
  assert.match(h.text(), /Exposure\s+\$108,472\.00/);
  assert.match(h.text(), /Entry fee · 0.02%\s+\$21\.69/);
  const auto = () => h.all().find(n => n.props.accessibilityRole === 'switch').props;
  assert.equal(auto().accessibilityState.checked, false);
  h.press('Automatic simulated exits');
  assert.equal(auto().accessibilityState.checked, true);
  assert.equal(h.all().find(n => n.props.label === 'Review order').props.disabled, true);
  h.input('Stop loss (optional)', '1.08');
  h.press('Review order');
  assert.match(h.text(), /Automatic simulated exits/);
  assert.equal(h.orders.length, 0);
  await h.press('Confirm virtual order');
  assert.equal(h.orders[0].automaticExits, true);
  assert.equal(h.orders[0].lots, 1);
  assert.equal(h.orders[0].leverage, 20);
  assert.equal(h.orders[0].quantity, 100000);
});

test('missing current marks disable review and invalidate confirmed actions', async () => {
  const h = fixture();
  h.workspace.wallet.positions.push({ symbol: 'BTC/USD', pricingSource: 'moving-demo-v1', quantity: 0.01, entry: 80000, direction: 'sell' });
  h.quotes['BTC/USD'] = 80000;
  h.render();
  h.press('Review order');
  const confirm = h.all().find(n => n.props.label === 'Confirm virtual order').props.onPress;
  delete h.quotes['BTC/USD'];
  h.render();
  assert.match(h.all().find(n => n.type === 'ErrorState').props.message, /Current prices/);
  await confirm();
  assert.equal(h.orders.length, 0);
});

test('a pending automatic exit rejects earlier approval and keeps storage retry available', async () => {
  const h = fixture();
  h.press('Review order');
  const confirm = h.all().find(n => n.props.label === 'Confirm virtual order').props.onPress;
  h.workspace.automaticExitPending = true;
  h.workspace.storageError = 'Automatic exit pending';
  h.workspace.retrySave = () => { h.workspace.automaticExitPending = false; };
  h.render();
  assert.equal(h.all().find(n => n.props.label === 'Review order').props.disabled, true);
  const notice = h.all().find(n => n.type === 'ErrorState').props;
  assert.equal(notice.message, h.workspace.storageError);
  notice.retry();
  h.render();
  await confirm();
  assert.equal(h.orders.length, 0);
  assert.equal(h.all().find(n => n.props.label === 'Review order').props.disabled, false);
});

test('calculator requires the learner’s risk budget, stop and direction, and offers no submit action', () => {
  const h = fixture({ calculator: true });
  h.input('Risk budget (USD)', '1');
  h.input('Stop distance in price units (USD)', '0.01');
  assert.match(h.text(), /Choose a side/);
  h.press('Sell');
  assert.match(h.text(), /Minimum lot exceeds/);
  h.input('Risk budget (USD)', '25');
  assert.match(h.text(), /0.02 lots · 2000 units · 1:1/);
  h.press('1:10');
  assert.match(h.text(), /Estimated loss including both fees/);
  assert.equal(h.all().some(n => n.type === 'AppButton'), false);
  assert.equal(h.orders.length, 0);
});
