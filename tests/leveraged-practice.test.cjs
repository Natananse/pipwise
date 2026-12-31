const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./support/local.cjs').local();
const { assets, money } = load('src/lib/market');
const { contractFor, lotQuantity, lotSize } = load('src/lib/contracts');
const { initialWallet, openOrder, orderCost, validateOrder, settlePractice, closePosition, summary } = load('src/lib/simulator');
const { calculatePositionSize, estimateOrderRisk } = load('src/lib/orderRisk');
const { isSavedWallet } = load('src/lib/walletPersistence');
const { createDemoMarket } = load('src/lib/demoMarket');
const { snapshotOf, validSnapshot, reconcileProgress } = load('src/lib/progressSync');
const { cashDetails, newGuide, guidePreview, nextGuide, validGuide } = load('src/lib/walkthrough');
const { earnedProgress } = load('src/lib/learningEvents');
const { emptyPractice } = load('src/lib/practiceLog');
const eur = { ...assets[0], price: 1.1 };
const yen = { ...assets.find(a => a.symbol === 'USD/JPY'), price: 150 };
const moving = { pricingSource: 'moving-demo-v1' };
const marks = { 'EUR/USD': eur.price, 'USD/JPY': yen.price };
const copy = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' differs from ' + expected);
function enter({ wallet = initialWallet, asset = eur, direction = 'buy', lots = .1, leverage = 10,
  stop, target, automaticExits = false, quotes = marks } = {}) {
  return openOrder(wallet, asset, direction, lotQuantity(asset.symbol, lots), stop, target,
    { ...moving, lots, leverage, automaticExits, quotes });
}

test('EUR/USD 0.10 lot settles the same gross, fees and net at 1:10 and 1:20', () => {
  for (const leverage of [10, 20]) {
    const settings = { lots: .1, leverage, automaticExits: false, quotes: marks };
    const cost = validateOrder(initialWallet, eur, 'buy', 10000, undefined, undefined, settings);
    const margin = 11000 / leverage;
    near(cost.exposure, 11000);
    near(cost.margin, margin);
    near(cost.fee, 2.2);
    const opened = copy(enter({ leverage }));
    assert.equal(isSavedWallet(opened), true);
    const position = opened.positions[0];
    assert.equal(position.leverage, leverage);
    assert.equal(position.lots, .1);
    assert.equal(position.contractVersion, 1);
    near(position.entryMargin, margin);
    near(cashDetails(opened, position, marks).collateral, margin);
    near(summary(opened, marks).freeMargin, leverage === 10 ? 8897.8 : 9447.8);
    const account = summary(opened, { 'EUR/USD': 1.101 });
    near(account.unrealized, 10);
    near(account.balance, 9997.8);
    near(account.freeMargin, account.cash + 10);
    const closed = copy(closePosition(opened, position.id, 1.101));
    assert.equal(isSavedWallet(closed), true);
    assert.equal(closed.history[0].exitReason, 'manual');
    near(closed.history[0].exitFee, 2.202);
    near(closed.history[0].pnl, 5.598);
    near(closed.cash, 10005.598);
    assert.equal(money(closed.cash), '$10,005.60');
    assert.throws(() => closePosition(closed, position.id, 1.101), /already closed/);
  }
});

test('individual virtual contract grids and caps apply to both sides, with no universal FX multiplier', () => {
  const expected = {
    'EUR/USD': [100000, .01, 30], 'GBP/USD': [100000, .01, 30], 'USD/JPY': [100000, .01, 30],
    'BTC/USD': [1, .01, 2], 'XAU/USD': [100, .01, 20], 'WTI/USD': [100, .01, 10], 'SPX/USD': [1, .1, 5],
  };
  for (const asset of assets) {
    const symbol = asset.symbol;
    const [multiplier, step, limit] = expected[symbol];
    const definition = contractFor(symbol);
    assert.equal(definition.minLots, step);
    assert.equal(definition.step, step);
    assert.deepEqual([...definition.leverages], [1, 2, 5, 10, 20, 30].filter(n => n <= limit));
    assert.equal(lotQuantity(symbol, step), step * multiplier);
    assert.equal(lotQuantity(symbol, 1), multiplier);
    for (const invalid of [NaN, Infinity, -1, 0, step / 2, step * 1.5, '1', 1e20]) {
      assert.throws(() => lotQuantity(symbol, invalid));
    }
    for (const leverage of [0, 3, limit * 2, Infinity, NaN, '1']) {
      assert.throws(() => enter({ asset, lots: step, leverage }), /leverage/);
    }
    for (const direction of ['buy', 'sell']) {
      const wallet = copy(enter({ asset, lots: step, leverage: limit, direction }));
      assert.equal(isSavedWallet(wallet), true);
      const p = wallet.positions[0];
      const exposure = symbol === 'USD/JPY' ? p.quantity : p.quantity * asset.price;
      near(p.entryMargin, exposure / limit);
      near(p.fee, exposure * .0002);
      const price = asset.price * 1.008;
      const gross = (direction === 'sell' ? -1 : 1) * exposure * .008 / (symbol === 'USD/JPY' ? 1.008 : 1);
      const exitFee = exposure * (symbol === 'USD/JPY' ? 1 : 1.008) * .0002;
      const closed = closePosition(wallet, p.id, price);
      assert.equal(isSavedWallet(copy(closed)), true);
      near(closed.cash, 10000 + gross - p.fee - exitFee);
    }
  }
  assert.equal(lotQuantity('EUR/USD', .29), 29000);
  assert.equal(lotQuantity('BTC/USD', .35), .35);
  assert.throws(() => contractFor('OTHER'));
  assert.throws(() => enter({ automaticExits: true }), /stop or target/);
  assert.throws(() => openOrder(initialWallet, eur, 'buy', 9999, undefined, undefined,
    { ...moving, lots: .1, leverage: 10, quotes: marks, automaticExits: false }), /step/);
});

test('free margin requires every mark, counts unrealized results and includes the new fee', () => {
  const first = enter({ lots: .8 });
  const lower = { 'EUR/USD': 1.09 };
  const higher = { 'EUR/USD': 1.11 };
  near(first.cash, 1182.4);
  near(summary(first, lower).freeMargin, 382.4);
  assert.equal(summary(first, {}).freeMargin, null);
  for (const mark of [undefined, null, NaN, -1, 0]) {
    assert.throws(() => enter({ wallet: first, asset: yen, quotes: { 'EUR/USD': mark } }), /Current prices/);
  }
  assert.throws(() => enter({ wallet: first, asset: yen, quotes: lower }), /free margin/);
  assert.throws(() => enter({ wallet: { ...initialWallet, cash: 1102.19 } }), /free margin/);
  const both = enter({ wallet: first, asset: yen, lots: .15, quotes: higher });
  near(both.cash, -320.6);
  const quotes = { ...higher, 'USD/JPY': 149 };
  near(summary(both, quotes).equity, 10000 - 17.6 - 3 + 800 - 15000 / 149);
  const one = closePosition(both, first.positions[0].id, 1.11);
  const final = closePosition(one, one.positions[0].id, 149);
  near(final.cash, 10000 + summary(final).realized);
});

test('automatic targets and stops use the first valid mark across gaps, even with another symbol missing', () => {
  const unknown = enter({ asset: yen, lots: .01 });
  for (const direction of ['buy', 'sell']) {
    const buy = direction === 'buy';
    const opened = enter({ wallet: unknown, direction, automaticExits: true, stop: buy ? 1.09 : 1.11, target: buy ? 1.11 : 1.09 });
    for (const mark of [0, NaN, undefined, 1.1001]) assert.equal(settlePractice(opened, { 'EUR/USD': mark }), opened);
    for (const price of [1.08, 1.09, 1.11, 1.12]) {
      const result = settlePractice(opened, { 'EUR/USD': price });
      const closed = result.history[0];
      assert.equal(closed.exitReason, (price > 1.1) === buy ? 'take-profit' : 'stop-loss');
      const simultaneous = closePosition(opened, closed.id, price);
      assert.equal(simultaneous.history[0].exitReason, closed.exitReason);
      assert.equal(isSavedWallet(copy(simultaneous)), true);
      assert.equal(closed.exit, price);
      near(closed.pnl, (buy ? 1 : -1) * 10000 * (price - 1.1) - 2.2 - 2 * price);
      assert.equal(isSavedWallet(copy(result)), true);
      assert.equal(result.positions.length, 1);
      assert.equal(settlePractice(result, { 'EUR/USD': 1.21 }), result);
    }
  }
});

test('warnings at 100% and liquidation at 50% are inclusive; an opted-in stop has priority', () => {
  const input = { wallet: { ...initialWallet, cash: 10002 }, asset: { ...eur, price: 1 }, leverage: 2 };
  const opened = enter(input);
  for (const [price, warning, closed] of [[.50001, false, false], [.5, true, false], [.25001, true, false], [.25, true, true]]) {
    const quotes = { 'EUR/USD': price };
    assert.equal(summary(opened, quotes).marginWarning, warning);
    assert.equal(!!settlePractice(opened, quotes).history.length, closed);
  }
  const stopped = settlePractice(enter({ ...input, automaticExits: true, stop: .9 }), { 'EUR/USD': .25 });
  assert.equal(stopped.history[0].exitReason, 'stop-loss');
  assert.equal(stopped.history.length, 1);
});

test('the manual-close learning milestone distinguishes automatic exits from manual and legacy closes', () => {
  const opened = enter({ automaticExits: true, stop: 1.09 });
  const stopped = settlePractice(opened, { 'EUR/USD': 1.08 });
  const manual = closePosition(opened, opened.positions[0].id, 1.1);
  const legacy = openOrder(initialWallet, eur, 'buy', 20);
  const earned = wallet => earnedProgress(emptyPractice, wallet.history).earned.includes('First manual close');
  assert.equal(earned(stopped), false);
  assert.equal(earned(manual), true);
  assert.equal(earned(closePosition(legacy, legacy.positions[0].id)), true);
});

test('new guide sizes use contract minimums while sub-minimum legacy positions remain closable', () => {
  for (const asset of assets) {
    const guide = newGuide(asset);
    assert.equal(Number(guide.lotDraft), contractFor(asset.symbol).minLots);
    assert.equal(Number(guide.quantity), lotQuantity(asset.symbol, Number(guide.lotDraft)));
    assert.ok(guidePreview(guide, asset));
  }
  const old = { ...newGuide(eur), quantity: '100', step: 'review' };
  delete old.lotDraft;
  assert.equal(validGuide(old), true);
  assert.equal(guidePreview(old, eur), null);
  assert.throws(() => nextGuide(old, 'review', eur), /lot minimum/);
  const filled = { ...old, step: 'closing', wallet: openOrder(initialWallet, eur, 'buy', 100, undefined, undefined, moving) };
  assert.equal(validGuide(filled), true);
  assert.equal(nextGuide(filled, 'closing', eur).wallet.history[0].quantity, 100);
});

test('FIFO stop-out rechecks total equity after each exit and never liquidates reminders or unleveraged trades', () => {
  const first = enter({ lots: .4 });
  const both = enter({ wallet: first, lots: .4 });
  const partial = settlePractice(both, { 'EUR/USD': 1.03 });
  assert.equal(partial.history[0].id, first.positions[0].id);
  assert.equal(partial.history[0].exitReason, 'stop-out');
  assert.equal(partial.positions.length, 1);
  assert.ok(summary(partial, { 'EUR/USD': 1.03 }).marginLevel > 50);
  const legacy = openOrder(initialWallet, eur, 'buy', 50, 1.09, 1.11, moving);
  const unchanged = copy(legacy);
  assert.equal(lotSize(legacy.positions[0].symbol, legacy.positions[0].quantity), .0005);
  assert.equal(settlePractice(legacy, { 'EUR/USD': .7 }), legacy);
  const fixed = enter({ wallet: legacy, lots: .01, leverage: 1, asset: yen, stop: 149 });
  const mixed = enter({ wallet: enter({ wallet: fixed, lots: .4 }), lots: .4 });
  assert.equal(settlePractice(mixed, { 'EUR/USD': .7 }), mixed);
  const gap = settlePractice(mixed, { 'EUR/USD': .7, 'USD/JPY': 145 });
  assert.equal(gap.history.length, 2);
  assert.equal(gap.positions.length, 2);
  assert.equal(gap.positions[0].leverage, 1);
  assert.deepEqual(copy(gap.positions[1]), unchanged.positions[0]);
  assert.ok(gap.cash < 0);
  assert.equal(isSavedWallet(copy(gap)), true);
  near(summary(gap).balance, 10000 + summary(gap).realized - fixed.positions[0].fee - legacy.positions[0].fee);
  assert.equal(settlePractice(gap, { 'EUR/USD': .6, 'USD/JPY': 140 }), gap);
});

test('the calculator rounds down against both constraints, including USD/JPY loss conversion and two full fees', () => {
  for (const asset of assets) for (const direction of ['buy', 'sell']) {
    const { step, leverages } = contractFor(asset.symbol);
    const leverage = leverages.at(-1);
    const distance = asset.price * .02;
    const stop = direction === 'buy' ? asset.price - distance : asset.price + distance;
    const min = lotQuantity(asset.symbol, step);
    const risk = estimateOrderRisk(asset, direction, min, stop, 10000).amount;
    const required = orderCost(asset, min, leverage).required;
    for (const [budget, funds] of [[risk * 3.9, required * 10], [risk * 10, required * 3.9]]) {
      const result = calculatePositionSize(asset, direction, budget, distance, leverage, funds);
      near(result.lots, 3 * step);
      near(result.risk, risk * 3);
      near(result.margin + result.fee, 3 * required);
      assert.ok(result.risk <= budget && result.margin + result.fee <= funds);
    }
    assert.match(calculatePositionSize(asset, direction, risk * .99, distance, leverage, required * 5).reason, /risk budget/);
    assert.match(calculatePositionSize(asset, direction, risk * 10, distance, leverage, required * .99).reason, /minimum lot/);
  }
  const yenSize = calculatePositionSize(yen, 'sell', 71, 1, 10, 1200);
  near(yenSize.risk, 10000 / 151 + 4);
  assert.equal(yenSize.quantity, 10000);
  // 100 gross loss + 2.20 entry fee + 2.18 exit fee. Subtracting 1.10
  // and 1.09 leaves a small binary error, which must not drop a full step.
  assert.equal(calculatePositionSize(eur, 'buy', 104.38, .01, 10, 1102.20).lots, .10);
  assert.equal(calculatePositionSize(eur, 'buy', 104.37999, .01, 10, 1102.20).lots, .09);
  assert.equal(calculatePositionSize(eur, 'buy', 104.38, .01, 10, 1102.19999).lots, .09);
  assert.equal(calculatePositionSize(eur, 'buy', 10.438, .01, 10, 110.22).lots, .01);
  for (const [budget, distance, leverage, funds] of [[0, 1, 5, 1e4], [100, -1, 5, 1e4], [100, 2, 5, 1e4],
    [100, .01, 7, 1e4], [100, .01, 5, null], [100, .01, 5, NaN]])
    assert.ok(calculatePositionSize(eur, 'buy', budget, distance, leverage, funds).reason);
});

test('backups retain new contract facts, reject tampered entries and reject a rewritten leverage history', () => {
  const prices = createDemoMarket().stringify();
  const wallet = enter({ stop: 1.09, automaticExits: true });
  const snapshot = data => snapshotOf({ wallet: data, favorites: [], completed: [], bookmarks: [] }, undefined, undefined, prices);
  const initial = snapshot(wallet);
  assert.equal(validSnapshot(copy(initial)), true);
  const closed = settlePractice(wallet, { 'EUR/USD': 1.08 });
  assert.equal(validSnapshot(copy(snapshot(closed))), true);
  for (const patch of [{ contractVersion: 2 }, { lots: .12 }, { leverage: 2 }, { automaticExits: 1 },
    { stopLoss: undefined }, { fee: .01 }, { exitReason: 'manual' }, { entryMargin: 1 }]) {
    const damaged = copy(initial);
    Object.assign(damaged.wallet.positions[0], patch);
    assert.equal(validSnapshot(damaged), false);
  }
  for (const patch of [{ pnl: 1 }, { exitReason: 'take-profit' }, { exitFee: .1 }]) {
    const damaged = copy(closed);
    Object.assign(damaged.history[0], patch);
    assert.equal(isSavedWallet(damaged), false);
  }
  const changed = copy(initial);
  changed.wallet.positions[0].leverage = 20;
  changed.wallet.positions[0].entryMargin /= 2;
  changed.wallet.cash += changed.wallet.positions[0].entryMargin;
  const remote = { revision: '01234567-0123-4123-8123-123456789abc', updatedAt: new Date().toISOString(), data: changed };
  assert.throws(() => reconcileProgress(initial, remote, { revision: 'older', walletHash: 'first' }, 'first', 'second'), /WALLET_CONFLICT/);
});
