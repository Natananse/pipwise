const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./support/local.cjs').local();
const { createDemoMarket } = load('src/lib/demoMarket');
const { assets } = load('src/lib/market');
const { marketTimeframes } = load('src/lib/marketTypes');
const { challengeQuote, exampleRules, startChallenge, markChallenge, tradeChallenge, validChallenge } = load('src/lib/virtualChallenge');

test('an exposed virtual account crosses UTC midnight, restores, and retains bounded histories without a mounted screen', () => {
  let time = Date.parse('2026-12-12T23:00:00.000Z');
  let market = createDemoMarket({ now: () => time });
  const quote = () => challengeQuote(market.getSnapshot(), time);
  let run = startChallenge(exampleRules, quote());
  run = tradeChallenge(run, quote(), { kind: 'open', account: run.id, sequence: 0, symbol: 'EUR/USD', direction: 'buy', quantity: 1000 });
  const entry = run.wallet.positions[0].entry;
  let previousEquity;
  const observe = () => { run = markChallenge(run, quote()); };
  let unsubscribe = market.subscribe(observe);
  for (let i = 1; i <= 7261; i++) {
    time += 1000;
    market.tick();
    const price = market.getQuote('EUR/USD').price;
    const expected = 10000 - entry * 1000 * .0002 + 1000 * (price - entry);
    assert.ok(Math.abs(run.latest.equity - expected) < 1e-8);
    if (i === 3599) previousEquity = expected;
    if (i === 4200) {
      unsubscribe();
      const saved = market.serialize();
      market = createDemoMarket({ now: () => time });
      assert.ok(market.restore(saved));
      run = JSON.parse(JSON.stringify(run));
      assert.ok(validChallenge(run));
      unsubscribe = market.subscribe(observe);
    }
  }
  unsubscribe();
  assert.equal(run.status, 'active');
  assert.equal(run.gaps, 0);
  assert.equal(run.days.length, 2);
  assert.ok(Math.abs(run.days[1].start - previousEquity) < 1e-8);
  assert.equal(run.marks.length, 64);
  for (const { symbol } of assets) for (const frame of marketTimeframes) {
    const { candles } = market.getSeries(symbol, frame);
    assert.equal(candles.length, 120);
    assert.equal(candles.at(-1).close, market.getQuote(symbol).price);
  }
  run = tradeChallenge(run, quote(), { kind: 'close', account: run.id, sequence: 1, id: run.wallet.positions[0].id });
  const exit = market.getQuote('EUR/USD').price;
  const expected = 10000 + 1000 * (exit - entry) - (entry + exit) * 1000 * .0002;
  assert.ok(Math.abs(run.wallet.cash - expected) < 1e-8);
  assert.ok(validChallenge(run));
});
