const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./support/local.cjs').local();
const { assets } = load('src/lib/market');
const { initialWallet } = load('src/lib/simulator');
const { newGuide, nextGuide, validGuide, suggestedMarket, startingTask, cashDetails, guideSize } = load('src/lib/walkthrough');
test('a market or goal is a suggestion, explicit last market always takes precedence', () => {
  const pref = { markets:['Gold and Silver','Forex'], experience:'Complete beginner', goal:'Practice trading' };
  assert.equal(suggestedMarket(pref),'XAU/USD');
  assert.equal(suggestedMarket({markets:['Forex']}),'EUR/USD');
  assert.equal(suggestedMarket(pref,'USD/JPY'),'USD/JPY');
  assert.equal(startingTask(pref),'guide');
  assert.equal(startingTask({experience:'Experienced',goal:'Improve strategies'}),'replay');
  assert.equal(startingTask({experience:'Complete beginner',goal:'Learn financial markets'}),'learn');
  assert.equal(startingTask({experience:'Experienced',goal:'Understand market analysis'}),'analyse');
  assert.equal(startingTask({experience:'Intermediate'}),'replay');
  assert.equal(startingTask({experience:'Intermediate',goal:'Practice trading'}),'analyse');
  assert.equal(startingTask({experience:'Intermediate',goal:'Improve strategies'}),'replay');
  assert.equal(guideSize('0,5'),.5);
  assert.ok(Number.isNaN(guideSize('0.4.5')));
});
test('guided entry, manual review, close and restart require distinct explicit actions on each market', () => {
  for (const base of assets) {
    const asset = base.symbol === 'EUR/USD' ? { ...base, price: 1.085 } : base;
    let g = newGuide(asset);
    for (const step of ['draft','review','filled','watch','closing']) {
      assert.equal(g.step,step);
      g = JSON.parse(JSON.stringify(nextGuide(g,step,asset)));
      assert.equal(nextGuide(g,step,asset),g);
      assert.equal(validGuide(g),true);
      assert.equal(g.wallet.history.length,step === 'closing' ? 1 : 0);
      if (step === 'draft') assert.equal(g.wallet.positions.length,0);
      if (step === 'review' && asset.symbol === 'EUR/USD') {
        const info = cashDetails(g.wallet,g.wallet.positions[0],{ 'EUR/USD':1.085 });
        assert.ok(Math.abs(info.equity - 9999.783) < 1e-8);
        assert.ok(Math.abs(info.available - 8914.783) < 1e-8);
        assert.equal(info.reserved,1085);
      }
    }
    assert.equal(g.step,'result');
    for (const missing of ['exit', 'exitFee']) {
      const damaged = JSON.parse(JSON.stringify(g));
      delete damaged.wallet.history[0][missing];
      assert.equal(validGuide(damaged),false);
    }
    assert.ok(g.wallet.cash < 10000);
    assert.equal(initialWallet.cash,10000);
    assert.equal(initialWallet.positions.length+initialWallet.history.length,0);
  }
});
