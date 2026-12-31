const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { module, exports: module.exports, require: name => imports[name], Date, Math, Number, Error, Set, JSON, Object });
  return module.exports;
}
const market = load('src/lib/market.ts');
const types = load('src/lib/marketTypes.ts', { './market': market });
const demo = load('src/lib/demoMarket.ts', { './market': market, './marketTypes': types });
const sim = load('src/lib/simulator.ts', { './market': market, './contracts': load('src/lib/contracts.ts') });
const started = Date.UTC(2026, 10, 5, 12, 0, 10);
const create = () => demo.createDemoMarket({ now: () => started, seed: 71 });
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

test('seeded ticks move up and down, stay positive, and every chart closes at the executable quote', () => {
  const first = create();
  const second = create();
  let increases = 0;
  let decreases = 0;
  let previous = first.getQuote('EUR/USD').price;
  for (let i = 1; i <= 2000; i++) {
    first.tick(started + i * 1000);
    second.tick(started + i * 1000);
    const quote = first.getQuote('EUR/USD').price;
    increases += quote > previous;
    decreases += quote < previous;
    previous = quote;
  }
  assert.ok(increases > 100 && decreases > 100);
  assert.equal(JSON.stringify(first.serialize()), JSON.stringify(second.serialize()));
  for (const asset of market.assets) {
    const quote = first.getQuote(asset.symbol);
    assert.ok(quote.price > 0 && quote.price >= asset.price * .5 && quote.price <= asset.price * 1.5);
    assert.match(quote.source, /simulated/);
    for (const timeframe of types.marketTimeframes) {
      const series = first.getSeries(asset.symbol, timeframe);
      assert.equal(series.candles.at(-1).close, quote.price);
      assert.equal(series.asOf, quote.asOf);
      assert.ok(series.candles.length <= 120);
      for (const [i, candle] of series.candles.entries()) {
        assert.ok(candle.low > 0);
        assert.ok(candle.low <= Math.min(candle.open, candle.close));
        assert.ok(candle.high >= Math.max(candle.open, candle.close));
        assert.ok(candle.time <= quote.asOf);
        assert.equal(candle.time % types.timeframeMilliseconds[timeframe], 0);
        if (i) assert.ok(candle.time > series.candles[i - 1].time);
      }
    }
  }
});

test('forming candles retain their open and extremes; new bars open at the previous tick', () => {
  const feed = create();
  const initial = feed.getSeries('EUR/USD', '1m').candles.at(-1);
  feed.tick(started + 1000);
  const first = feed.getSeries('EUR/USD', '1m').candles.at(-1);
  feed.tick(started + 2000);
  const second = feed.getSeries('EUR/USD', '1m').candles.at(-1);
  assert.equal(second.time, initial.time);
  assert.equal(second.open, initial.open);
  assert.ok(second.high >= first.high && second.low <= first.low);
  const priorPrice = feed.getQuote('EUR/USD').price;
  feed.tick(started + 51000);
  const next = feed.getSeries('EUR/USD', '1m').candles.at(-1);
  assert.equal(next.time, initial.time + 60000);
  assert.equal(next.open, priorPrice);
});

test('moving minute candles stay on the scale of the seeded history without synchronized price cycles', () => {
  const feed = demo.createDemoMarket({ now: () => Date.parse('2026-12-13T12:00:00Z') });
  const meanRange = bars => bars.reduce((sum, bar) => sum + bar.high - bar.low, 0) / bars.length;
  const minutes = symbol => feed.getSeries(symbol, '1m').candles;
  const initial = market.assets.map(({ symbol }) => meanRange(minutes(symbol).slice(0, -1)));
  const directions = market.assets.map(() => new Set());
  const elapsedMinutes = 45;
  for (let second = 0; second < elapsedMinutes * 60; second++) {
    const previous = feed.getSnapshot();
    feed.tick();
    if (second >= 30) continue;
    for (const [index, { symbol }] of market.assets.entries()) {
      const price = feed.getQuote(symbol).price;
      const direction = Math.sign(price - previous.quotes[symbol].price);
      assert.notEqual(direction, 0, symbol + ' should move at its displayed precision');
      assert.equal(minutes(symbol).at(-1).close, price);
      directions[index].add(direction);
    }
  }
  const paths = new Set();
  for (const [index, { symbol }] of market.assets.entries()) {
    assert.equal(directions[index].size, 2, symbol + ' should show both directions');
    const bars = minutes(symbol).slice(-elapsedMinutes - 1, -1);
    const ratio = meanRange(bars) / initial[index];
    // A shared 45-second trend once made new bars 5–6× larger than adjacent
    // seeded bars and repeatedly drew the same three-bar pattern on all FX pairs.
    assert.ok(ratio > 0.4 && ratio < 2, symbol + ' minute range ratio ' + ratio);
    const withWicks = bars.filter(bar => bar.high > Math.max(bar.open, bar.close) && bar.low < Math.min(bar.open, bar.close));
    assert.ok(withWicks.length > bars.length / 3, symbol + ' should form both upper and lower wicks');
    paths.add(bars.map(bar => Math.sign(bar.close - bar.open)).join(','));
  }
  assert.equal(paths.size, market.assets.length);
  checkMarket(feed);
});

test('reference levels use completed bars and cannot look ahead into the forming candle', () => {
  const feed = create();
  const original = JSON.stringify(feed.getLevels('EUR/USD', '1m'));
  for (let i = 1; i < 40; i++) feed.tick(started + i * 1000);
  assert.equal(JSON.stringify(feed.getLevels('EUR/USD', '1m')), original);
  const completed = feed.getSeries('EUR/USD', '1m').candles.slice(0, -1);
  const levels = feed.getLevels('EUR/USD', '1m');
  const prior = completed.at(-1);
  closeTo(levels.find(level => level.label.startsWith('Pivot')).price, (prior.high + prior.low + prior.close) / 3);
  closeTo(levels[0].price, Math.max(...completed.slice(-20).map(candle => candle.high)));
  closeTo(levels.at(-1).price, Math.min(...completed.slice(-20).map(candle => candle.low)));
  feed.tick(started + 60000);
  assert.notEqual(JSON.stringify(feed.getLevels('EUR/USD', '1m')), original);
});

test('EUR/USD at the upper price boundary still produces restorable precision-safe quotes', () => {
  const feed = create();
  const snapshot = feed.serialize();
  const state = snapshot.states['EUR/USD'];
  state.random = 1875; // Positive next step, pushing against the upper bound.
  snapshot.quotes['EUR/USD'].price = 1.62707;
  for (const series of Object.values(state.series)) {
    const last = series.candles.at(-1);
    last.close = last.high = 1.62707;
  }
  assert.equal(feed.restore(snapshot), true);
  feed.tick();
  assert.ok(feed.getQuote('EUR/USD').price <= 1.08472 * 1.5);
  assert.equal(create().restore(feed.serialize()), true);
});

test('pauses preserve all completed bars and advance just one observed simulation tick on restart', () => {
  const feed = create();
  const saved = feed.serialize();
  for (const minutes of [1, 30, 120, 480, 12 * 24 * 60]) {
    const resumedAt = started + minutes * 60000;
    const restored = demo.createDemoMarket({ now: () => resumedAt });
    assert.equal(restored.restore(saved), true);
    restored.tick(resumedAt);
    assert.equal(restored.getSnapshot().asOf, started + 1000);
    for (const { symbol } of market.assets) {
      for (const frame of types.marketTimeframes) {
        const before = feed.getSeries(symbol, frame).candles;
        const after = restored.getSeries(symbol, frame).candles;
        assert.equal(after.length, 120);
        assert.equal(JSON.stringify(after.slice(0, -1)), JSON.stringify(before.slice(0, -1)));
      }
    }
    const revision = restored.getSnapshot().revision;
    restored.tick(resumedAt); restored.tick(resumedAt - 1000); restored.tick(NaN);
    assert.equal(restored.getSnapshot().revision, revision);
    checkMarket(restored);
  }
});

test('a clock rollback still loads the saved simulation and preserves naturally flat bars', () => {
  const feed = create();
  const earlier = demo.createDemoMarket({ now: () => started - 86400000 });
  const snapshot = feed.serialize();
  const flat = snapshot.states['EUR/USD'].series['1m'].candles.at(-2);
  flat.open = flat.high = flat.low = flat.close;
  assert.equal(earlier.restore(snapshot), true);
  earlier.tick();
  assert.deepEqual(earlier.getSeries('EUR/USD', '1m').candles.at(-2), flat);
  assert.equal(earlier.getSnapshot().asOf, started + 1000);
});

test('December 12 default seed has the exact first minute open on the preceding five-minute bar', () => {
  const feed = demo.createDemoMarket({ now: () => Date.parse('2026-12-12T09:00:00Z') });
  const minutes = feed.getSeries('EUR/USD', '1m').candles;
  const prior = feed.getSeries('EUR/USD', '5m').candles.at(-2);
  assert.equal(prior.open, minutes.find(bar => bar.time === prior.time).open);
  checkMarket(feed);
});

test('saved quotes, candles and random sequence restore together without resetting position marks', () => {
  const first = create();
  first.tick(started + 1000);
  first.tick(started + 2000);
  const restored = demo.createDemoMarket({ now: () => started + 10000, seed: 99 });
  assert.equal(restored.restore(first.serialize()), true);
  assert.equal(restored.getQuote('EUR/USD').price, first.getQuote('EUR/USD').price);
  first.tick(started + 11000);
  restored.tick(started + 11000);
  assert.equal(JSON.stringify(first.serialize()), JSON.stringify(restored.serialize()));
  const corrupt = first.serialize();
  corrupt.quotes['EUR/USD'].price = -1;
  assert.equal(restored.restore(corrupt), false);
  const badMetadata = first.serialize();
  badMetadata.quotes['EUR/USD'].changePercent = null;
  assert.equal(restored.restore(badMetadata), false);
  assert.equal(restored.restore(null), false);
});

test('one quote drives order entry, displayed mark, exit fee and wallet P&L', () => {
  const feed = create();
  feed.tick(started + 1000);
  const entryAsset = feed.getAsset('EUR/USD');
  const opened = sim.openOrder(sim.initialWallet, entryAsset, 'buy', 100, undefined, undefined, { pricingSource: demo.demoPricingSource });
  const position = opened.positions[0];
  assert.equal(position.entry, feed.getSeries(position.symbol, '1m').candles.at(-1).close);
  feed.tick(started + 2000);
  const exit = feed.getQuote(position.symbol).price;
  const gain = (exit - position.entry) * position.quantity;
  closeTo(sim.summary(opened, { [position.symbol]: exit }).unrealized, gain);
  assert.throws(() => sim.closePosition(opened, position.id));
  const closed = sim.closePosition(opened, position.id, exit);
  closeTo(closed.history[0].exit, exit);
  closeTo(closed.history[0].pnl, gain - position.fee - exit * position.quantity * sim.feeRate);
  closeTo(closed.cash, sim.initialWallet.cash + closed.history[0].pnl);
  assert.equal(opened.positions.length, 1);
});

test('legacy positions keep their fixed valuation even when moving quotes are supplied', () => {
  const eur = market.assets[0];
  const legacy = sim.openOrder(sim.initialWallet, eur, 'buy', 100);
  assert.equal(sim.summary(legacy, { [eur.symbol]: eur.price * 2 }).unrealized, 0);
  const closed = sim.closePosition(legacy, legacy.positions[0].id, eur.price * 2);
  assert.equal(closed.history[0].exit, eur.price);
  for (const price of [NaN, Infinity, -1, 0]) assert.throws(() => sim.openOrder(sim.initialWallet, { ...eur, price }, 'buy', 1));
});

test('moving USD/JPY long and short close at the same quote with dollar collateral and fees', () => {
  const feed = create();
  const asset = feed.getAsset('USD/JPY');
  for (const direction of ['buy', 'sell']) {
    const opened = sim.openOrder(sim.initialWallet, asset, direction, 100, undefined, undefined, { pricingSource: demo.demoPricingSource });
    const position = opened.positions[0];
    const exit = asset.price + 1;
    const gain = 100 / exit * (direction === 'buy' ? 1 : -1);
    closeTo(sim.summary(opened, { [asset.symbol]: exit }).unrealized, gain);
    const closed = sim.closePosition(opened, position.id, exit);
    closeTo(closed.cash, 10000 + gain - .04);
    closeTo(closed.history[0].pnl, gain - .04);
    for (const invalid of [0, NaN, Infinity, -1]) assert.throws(() => sim.closePosition(opened, position.id, invalid));
  }
});

function assertSynchronized(asset, frames, asOf, mark) {
  let smaller;
  for (const timeframe of types.marketTimeframes) {
    const bars = frames[timeframe];
    const span = types.timeframeMilliseconds[timeframe];
    assert.equal(bars.at(-1).time, Math.floor(asOf / span) * span);
    assert.equal(bars.at(-1).close, mark);
    for (const [i, bar] of bars.entries()) {
      if (i) {
        assert.equal(bar.time - bars[i - 1].time, span);
        assert.equal(bar.open, bars[i - 1].close);
      }
      for (const key of ['open', 'high', 'low', 'close']) {
        assert.equal(bar[key], Number(bar[key].toFixed(asset.precision)));
      }
      if (!smaller || bar.time + span <= smaller[0].time) continue;
      const group = smaller.filter(child => child.time >= bar.time && child.time < bar.time + span);
      assert.equal(bar.close, group.at(-1).close);
      if (bar.time < smaller[0].time) {
        assert.ok(group.every(child => bar.high >= child.high && bar.low <= child.low));
      } else {
        assert.equal(bar.open, group[0].open);
        assert.equal(bar.high, Math.max(...group.map(child => child.high)));
        assert.equal(bar.low, Math.min(...group.map(child => child.low)));
      }
    }
    smaller = bars;
  }
}

function checkMarket(feed) {
  for (const asset of market.assets) {
    const { asOf, price } = feed.getQuote(asset.symbol);
    const frames = Object.fromEntries(types.marketTimeframes.map(frame => [frame, feed.getSeries(asset.symbol, frame).candles]));
    assertSynchronized(asset, frames, asOf, price);
  }
}

test('all six overlapping OHLC histories agree before ticks, at UTC rollover, after inactivity and on restart', () => {
  const midnight = Date.UTC(2026, 10, 6);
  const feed = demo.createDemoMarket({ now: () => midnight - 17 * 60000 - 1000 });
  checkMarket(feed);
  for (let t = midnight - 17 * 60000; t < midnight; t += 7000) feed.tick(t);
  checkMarket(feed);
  feed.tick(midnight);
  checkMarket(feed);
  const resumed = midnight + 9 * 86400000 + 27 * 60000;
  feed.tick(resumed);
  checkMarket(feed);
  const next = demo.createDemoMarket({ now: () => resumed + 1000 });
  assert.equal(next.restore(feed.serialize()), true);
  checkMarket(next);
  assert.equal(JSON.stringify(next.serialize()), JSON.stringify(feed.serialize()));
});

test('legacy mismatched saved histories are reconciled without changing executable prices or mutating the save', () => {
  const feed = create();
  feed.tick(started + 1000);
  const saved = feed.serialize();
  for (const state of Object.values(saved.states)) {
    for (const frame of types.marketTimeframes.slice(1)) {
      const bar = state.series[frame].candles.at(-2);
      bar.high *= 1.05;
      bar.low *= 0.95;
    }
  }
  const original = JSON.stringify(saved);
  const restored = demo.createDemoMarket({ now: () => started + 2000 });
  assert.equal(restored.restore(saved), true);
  assert.equal(JSON.stringify(saved), original);
  assert.equal(JSON.stringify(restored.getSnapshot().quotes), JSON.stringify(feed.getSnapshot().quotes));
  checkMarket(restored);
  const invalid = restored.serialize();
  invalid.states['EUR/USD'].series['5m'].candles.pop();
  assert.equal(restored.restore(invalid), false);
  checkMarket(restored);
});

test('fixed sample charts agree on market time, comparison price, latest quote and all overlapping OHLC', () => {
  const { sampleMarket } = load('src/lib/marketSample.ts', { './market': market });
  for (const asset of market.assets) {
    const frames = {};
    const day = sampleMarket(asset, '1D');
    const previousClose = day.series.candles.at(-2).close;
    for (const frame of types.marketTimeframes) {
      const { quote, series } = sampleMarket(asset, frame);
      assert.equal(quote.price, asset.price);
      assert.equal(quote.asOf, day.quote.asOf);
      assert.equal(series.asOf, quote.asOf);
      assert.equal(quote.changePercent, (asset.price / previousClose - 1) * 100);
      frames[frame] = series.candles;
      assert.equal(JSON.stringify(market.generateCandles(asset, frame)), JSON.stringify(frames[frame]));
    }
    assertSynchronized(asset, frames, day.quote.asOf, asset.price);
  }
});
