const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, imports = {}) { const module = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module, exports: module.exports, require: name => imports[name], Date, Math, Number, Error }); return module.exports; }
const market = load('src/lib/market.ts');
const sim = load('src/lib/simulator.ts', { './market': market, './contracts': load('src/lib/contracts.ts') });
const eur = market.assets[0];
test('opening and closing a long returns collateral and deducts both fees', () => { const opened = sim.openOrder(sim.initialWallet, eur, 'buy', 100); assert.equal(opened.positions.length, 1); assert.ok(Math.abs(sim.summary(opened).equity - (10000 - eur.price * 100 * sim.feeRate)) < 1e-8); const closed = sim.closePosition(opened, opened.positions[0].id); assert.equal(closed.positions.length, 0); assert.equal(closed.history.length, 1); assert.ok(Math.abs(closed.cash - (10000 - eur.price * 100 * sim.feeRate * 2)) < 1e-8); });
test('short and long profit calculations move in opposite directions', () => { const long = sim.openOrder(sim.initialWallet, eur, 'buy', 100).positions[0]; const short = { ...long, direction: 'sell' }; assert.ok(sim.pnl(long, eur.price + 0.1) > 0); assert.ok(sim.pnl(short, eur.price + 0.1) < 0); });
test('orders reject invalid quantity, unavailable funds and invalid protective levels', () => { for (const q of [0, -1, NaN, Infinity, 1e12]) assert.throws(() => sim.openOrder(sim.initialWallet, eur, 'buy', q)); assert.throws(() => sim.openOrder(sim.initialWallet, eur, 'buy', 10, eur.price + 1)); assert.throws(() => sim.openOrder(sim.initialWallet, eur, 'sell', 10, undefined, eur.price + 1)); assert.throws(() => sim.closePosition(sim.initialWallet, 'missing')); });
test('wallet inputs remain immutable and sequential orders respect available funds', () => { const first = sim.openOrder(sim.initialWallet, eur, 'sell', 5000); assert.equal(sim.initialWallet.cash, 10000); assert.equal(sim.initialWallet.positions.length, 0); assert.throws(() => sim.openOrder(first, eur, 'buy', 5000)); });
test('simulated candles are deterministic, chronological, and bounded by OHLC', () => { const candles = market.generateCandles(eur); assert.equal(candles.length, 110); assert.equal(JSON.stringify(candles), JSON.stringify(market.generateCandles(eur))); candles.forEach((c, i) => { assert.ok(c.high >= c.open && c.high >= c.close); assert.ok(c.low <= c.open && c.low <= c.close); if (i) assert.ok(c.time > candles[i - 1].time); }); });

const yen = market.assets.find(asset => asset.symbol === 'USD/JPY');
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

test('USD notional preserves USD-quoted assets and values USD/JPY base units as dollars', () => {
  closeTo(market.usdNotional(eur, 100), eur.price * 100);
  closeTo(market.usdNotional(market.assets.find(asset => asset.symbol === 'BTC/USD'), 0.01), 674.328);
  closeTo(market.usdNotional(yen, 100), 100);
});

test('USD/JPY reserves dollar collateral and deducts dollar entry and exit fees', () => {
  for (const side of ['buy', 'sell']) {
    const opened = sim.openOrder(sim.initialWallet, yen, side, 100);
    closeTo(opened.cash, 9899.98);
    closeTo(opened.positions[0].fee, 0.02);
    closeTo(sim.summary(opened).reserved, 100);
    closeTo(sim.summary(opened).equity, 9999.98);
    const closed = sim.closePosition(opened, opened.positions[0].id);
    closeTo(closed.cash, 9999.96);
    closeTo(closed.history[0].pnl, -0.04);
    assert.equal(closed.positions.length, 0);
    assert.equal(opened.positions.length, 1);
    assert.equal(sim.initialWallet.cash, 10000);
    assert.equal(sim.initialWallet.positions.length, 0);
  }
});

test('USD/JPY converts both long and short yen P&L at the current quote', () => {
  const position = sim.openOrder(sim.initialWallet, yen, 'buy', 100).positions[0];
  const short = { ...position, direction: 'sell' };
  const higher = yen.price + 1;
  const lower = yen.price - 1;
  closeTo(sim.pnl(position, higher), 100 / higher);
  closeTo(sim.pnl(short, higher), -100 / higher);
  closeTo(sim.pnl(position, lower), -100 / lower);
  closeTo(sim.pnl(short, lower), 100 / lower);
});

test('USD/JPY close returns original USD collateral plus converted movement, net of fees', () => {
  const opened = sim.openOrder(sim.initialWallet, { ...yen, price: yen.price - 1 }, 'buy', 100);
  const gain = 100 / yen.price;
  closeTo(sim.summary(opened).unrealized, gain);
  closeTo(sim.summary(opened).equity, 9999.98 + gain);
  const closed = sim.closePosition(opened, opened.positions[0].id);
  closeTo(closed.cash, 10000 + gain - 0.04);
  closeTo(closed.history[0].pnl, gain - 0.04);
  closeTo(sim.summary(closed).realized, gain - 0.04);
  closeTo(opened.cash, 9899.98);
});

test('USD/JPY available-funds validation includes fees with base-dollar quantities', () => {
  const wallet = { ...sim.initialWallet, cash: 100 };
  assert.throws(() => sim.openOrder(wallet, yen, 'buy', 100));
  const quantity = wallet.cash / (market.usdNotional(yen, 1) * (1 + sim.feeRate));
  const opened = sim.openOrder(wallet, yen, 'buy', quantity);
  closeTo(opened.cash, 0);
  closeTo(sim.summary(opened).reserved, quantity);
});

const { portfolioAnalytics } = load('src/lib/analytics.ts', { './simulator': sim });
const { estimateOrderRisk } = load('src/lib/orderRisk.ts', { './market': market, './simulator': sim });
const moving = { pricingSource: 'moving-demo-v1' };

test('all seven markets reconcile both directions at lower, unchanged and higher prices', () => {
  for (const asset of market.assets) {
    const baseUSD = asset.symbol === 'USD/JPY';
    const units = baseUSD ? 1500 : 1500 / asset.price;
    for (const side of ['buy', 'sell']) {
      const opened = sim.openOrder(sim.initialWallet, asset, side, units, undefined, undefined, moving);
      const p = opened.positions[0];
      closeTo(p.fee, 0.3);
      closeTo(opened.cash, 8499.7);
      for (const change of [-0.02, 0, 0.02]) {
        const exit = asset.price * (1 + change);
        const gross = (side === 'buy' ? 1 : -1) * (baseUSD ? 1500 * change / (1 + change) : 1500 * change);
        const exitFee = baseUSD ? 0.3 : 0.3 * (1 + change);
        const account = sim.summary(opened, { [asset.symbol]: exit });
        closeTo(account.balance, 9999.7);
        closeTo(account.available, 8499.7);
        closeTo(account.equity, 9999.7 + gross);
        const closed = sim.closePosition(opened, p.id, exit);
        closeTo(closed.history[0].exitFee, exitFee);
        closeTo(closed.history[0].pnl, gross - 0.3 - exitFee);
        closeTo(closed.cash, account.equity - exitFee);
        closeTo(closed.cash, 10000 + sim.summary(closed).realized);
        assert.throws(() => sim.closePosition(closed, p.id, exit), /already closed/);
        if (gross < 0) {
          const risk = estimateOrderRisk(asset, side, units, exit, 10000);
          closeTo(risk.amount, -closed.history[0].pnl);
          closeTo(risk.percent, -closed.history[0].pnl / 100);
        }
      }
    }
  }
});

test('overlapping positions reconcile cash, equity and closed analytics across serializations', () => {
  let wallet = sim.initialWallet;
  const roundTrip = value => JSON.parse(JSON.stringify(value));
  const marks = {};
  for (const asset of market.assets) {
    wallet = roundTrip(sim.openOrder(wallet, asset, 'sell', 500 / market.usdNotional(asset, 1), undefined, undefined, moving));
    marks[asset.symbol] = asset.price * (wallet.positions.length % 2 ? 1.1 : 0.9);
  }
  while (wallet.positions.length) {
    const before = portfolioAnalytics(wallet, marks);
    closeTo(before.equity, before.curve.at(-1) - before.openFees + before.unrealized);
    closeTo(before.available + before.reserved, before.balance);
    const position = wallet.positions.at(-1);
    wallet = roundTrip(sim.closePosition(wallet, position.id, marks[position.symbol]));
    const after = portfolioAnalytics(wallet, marks);
    closeTo(after.equity, before.equity - wallet.history[0].exitFee);
  }
  const final = portfolioAnalytics(wallet, marks);
  closeTo(final.curve.at(-1), wallet.cash);
  closeTo(final.winRate, 3 / 7 * 100);
  closeTo(final.equity, 10000 + final.grossProfit - final.grossLoss);
  assert.equal(final.openFees, 0);
});

test('the closed curve respects actual trade sequence even at identical timestamps', () => {
  const history = [0, -202, 100].map(pnl => ({ pnl, closed: '2026-10-31T10:00:00Z' }));
  const stats = portfolioAnalytics({ ...sim.initialWallet, history });
  assert.deepEqual(Array.from(stats.curve), [10000, 10100, 9898, 9898]);
  closeTo(stats.maxDrawdown, 2);
  closeTo(stats.profitFactor, 100 / 202);
  assert.equal(stats.breakeven, 1);
});

test('malformed inputs cannot silently trade as sells, overflow the wallet, or show zero risk', () => {
  assert.throws(() => sim.openOrder(sim.initialWallet, eur, 'hold', 1));
  assert.throws(() => sim.openOrder(sim.initialWallet, eur, 'buy', Number.MIN_VALUE));
  assert.throws(() => sim.openOrder({ ...sim.initialWallet, cash: NaN }, eur, 'buy', 1));
  assert.ok('reason' in estimateOrderRisk(yen, 'buy', 1, Number.MIN_VALUE, 10000));
  assert.ok('reason' in estimateOrderRisk(eur, 'buy', 1, 1, Number.MIN_VALUE));
  assert.equal(market.money(-0.0025), '−$0.0025');
  assert.equal(market.money(0.000001), '$0.000001');
  assert.equal(market.money(10000), '$10,000.00');
});

test('missing moving marks leave equity and open P&L unknown, including after restore', () => {
  const opened = sim.openOrder(sim.initialWallet, eur, 'buy', 100, undefined, undefined, moving);
  const p = opened.positions[0];
  for (const mark of [undefined, null, 0, -1, Infinity, NaN]) {
    const totals = sim.summary(JSON.parse(JSON.stringify(opened)), { [p.symbol]: mark });
    assert.equal(sim.pnl(p, mark), null);
    assert.equal(totals.unrealized, null);
    assert.equal(totals.equity, null);
    assert.equal(totals.available, opened.cash);
    assert.equal(totals.realized, 0);
    assert.throws(() => sim.closePosition(opened, p.id, mark));
  }
  assert.equal(sim.summary(opened, { [p.symbol]: p.entry }).unrealized, 0);
});

test('independent fee, FX conversion and account fixtures within one hundred-millionth of a dollar', () => {
  for (const [asset, side, entry, exit, gross, fee, exitFee, net] of [
    [eur, 'buy', 1.085, 1.086, 1, 0.217, 0.2172, 0.5658],
    [eur, 'sell', 1.085, 1.086, -1, 0.217, 0.2172, -1.4342],
    [yen, 'buy', 150, 151, 1000 / 151, 0.2, 0.2, 6.2225165563],
    [yen, 'sell', 150, 149, 1000 / 149, 0.2, 0.2, 6.3114093960],
  ]) {
    const w = sim.openOrder(sim.initialWallet, { ...asset, price: entry }, side, 1000, undefined, undefined, moving);
    closeTo(w.positions[0].fee, fee);
    closeTo(sim.summary(w, { [asset.symbol]: exit }).unrealized, gross);
    const result = sim.closePosition(w, w.positions[0].id, exit);
    closeTo(result.history[0].exitFee, exitFee);
    closeTo(result.history[0].pnl, net);
    closeTo(result.cash, 10000 + net);
  }
  const risk = estimateOrderRisk({ ...eur, price: 1.086 }, 'buy', 100, 1.08, 10000);
  closeTo(risk.amount, 0.64332);
  closeTo(risk.percent, 0.0064332);
  const { formatRisk } = load('src/lib/orderRisk.ts', { './simulator': sim });
  assert.deepEqual([0, null, NaN, risk.percent, .01].map(formatRisk), ['0.00%', '—', '—', '<0.01%', '0.01%']);
  assert.match(estimateOrderRisk(eur, 'buy', 1, 1, null).reason, /unavailable/);
});
