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

test('tutorial previews use the simulator for flat and adverse closes on both sides, including USD/JPY and invalid sizes', () => {
  const { guidePreview } = load('src/lib/walkthrough');
  const { openOrder, closePosition } = load('src/lib/simulator');
  for (const asset of assets) {
    for (const side of ['buy', 'sell']) {
      const g = { ...newGuide(asset), side };
      const before = JSON.stringify(g);
      const preview = guidePreview(g, asset);
      const tutorial = openOrder(g.wallet, asset, side, guideSize(g.quantity), undefined, undefined, { pricingSource: 'moving-demo-v1' });
      assert.equal(preview.available, tutorial.cash);
      assert.ok(preview.adverse.net < preview.flat.net);
      assert.ok(preview.flat.net < 0);
      assert.equal(preview.flat.net, -2 * tutorial.positions[0].fee);
      const close = closePosition(tutorial, tutorial.positions[0].id, preview.adversePrice);
      assert.equal(preview.adverse.net, close.history[0].pnl);
      assert.equal(JSON.stringify(g), before);
      assert.equal(guidePreview({ ...g, step: 'watch' }, asset), null);
      for (const quantity of ['1e20', '9999999999', '0', '-5', '1.2.3', '']) {
        assert.equal(guidePreview({ ...g, quantity }, asset), null);
      }
    }
  }
});

function mountGuide(language = 'en') {
  const initial = assets.find(a => a.symbol === 'EUR/USD');
  let saved = newGuide(initial), price = 1.085, cursor = 0, focused = true;
  const effects = [], slots = [], listeners = new Set(), work = { language, wallet: initialWallet };
  const react = {
    createElement: (type, props, ...children) => typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children },
    useRef: value => slots[cursor++] ||= { current: value },
    useState: initial => {
      const slot = slots[cursor++] ||= { value: initial };
      return [slot.value, value => { slot.value = typeof value === 'function' ? value(slot.value) : value; }];
    },
    useLayoutEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, j) => value !== slots[i].deps[j])) {
        slots[i]?.cleanup?.();
        slots[i] = { deps };
        effects.push(() => { slots[i].cleanup = fn(); });
      }
    },
  };
  react.default = react;
  const state = { currentState: 'active', addEventListener(_evt, fn) { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } };
  const store = { ready: true, error: '', update: fn => { saved = fn(saved); } };
  const testApp = require('./support/local.cjs').local({
    react, 'react-native': { View: 'View', AppState: state },
    'expo-router': { router: { canGoBack: () => false, replace() {} }, useIsFocused: () => focused },
    '../components/CashExplainer': { CashExplainer: 'CashExplainer' },
    '../components/LessonTip': {}, '../components/PredictionChart': {},
    '../components/PracticeScreen': { PracticeAction: 'Action', PracticeScreen: 'Screen' },
    './design': { AppInput: 'Input', IconButton: 'IconButton', Chip: 'Chip', Row: 'Row', Label: 'Label' },
    '../components/design': { GlassCard: 'Card', Chip: 'Chip', AppButton: 'Button', AppInput: 'Input', Label: 'Label', ErrorState: 'Error' },
    '../lib/workspace': { useWorkspace: () => ({ ...work, loaded: true, update: patch => Object.assign(work, patch) }) },
    '../lib/learnerRecords': { useLearnerRecord: () => ({ ...store, value: saved }) },
    '../lib/demoMarketProvider': { useDemoMarket: () => ({
      ready: true, quotes: { 'EUR/USD': price },
      market: { getAsset: () => ({ ...initial, price }), getSeries: () => ({ candles: [] }) },
    }) },
  })('src/app/walkthrough');
  const nodes = value => Array.isArray(value) ? value.flatMap(nodes) : value && typeof value === 'object' ? [value, ...nodes(value.children)] : [];
  const render = () => {
    cursor = 0;
    const tree = nodes(testApp.default());
    effects.splice(0).forEach(fn => fn());
    return tree;
  };
  const action = () => render().find(n => n.type === 'Action');
  const button = label => render().find(n => n.label === label);
  const text = () => render().filter(n => n.type === 'Label').map(n => n.children.join('')).join(' ');
  return {
    action, button, text, work, store, current: () => saved, quote: value => { price = value; },
    focus(value) { focused = value; render(); },
    switch(value) { state.currentState = value; for (const fn of [...listeners]) fn(value); render(); },
  };
}

test('guided trade teaches fees and a downside scenario, rejects stale reviews and keeps all six steps on a separate balance', () => {
  const h = mountGuide();
  assert.match(h.text(), /Step 1 \/ 6/);
  h.button('Lot size').onChangeText('invalid');
  assert.equal(h.action().disabled, true);
  assert.doesNotMatch(h.text(), /NaN/);
  h.button('Lot size').onChangeText('0.01');
  assert.equal(h.current().quantity, '1000');
  assert.match(h.text(), /Leverage locked at 1:1/);
  h.switch('background'); h.switch('active');
  h.action().onPress();
  const old = h.action().onPress;
  h.button('What if it moves 1% against me?').onPress();
  assert.match(h.text(), /Example only/);
  h.button('Edit order').onPress();
  h.action().onPress();
  old();
  assert.equal(h.current().step, 'review');
  h.switch('background'); h.switch('active');
  assert.equal(h.current().step, 'draft');
  h.action().onPress();
  const confirm = h.action().onPress;
  h.quote(1.086);
  confirm(); confirm();
  assert.equal(h.current().wallet.positions.length, 1);
  assert.equal(h.current().wallet.positions[0].entry, 1.086);
  h.action().onPress();
  h.action().onPress();
  const close = h.action().onPress;
  h.switch('inactive'); h.switch('active');
  close();
  assert.equal(h.current().step, 'watch');
  h.action().onPress();
  h.quote(1.085);
  h.action().onPress();
  assert.match(h.text(), /Step 6 \/ 6/);
  assert.equal(h.current().wallet.history[0].exit, 1.085);
  assert.equal(h.work.wallet.history.length, 0);
  assert.equal(h.work.wallet.cash, 10000);
  h.button('Practice again').onPress();
  assert.equal(h.current().step, 'draft');
});

test('Amharic tutorial supports decimal commas and pauses submission on a failed save or unfocused route', () => {
  const h = mountGuide('am');
  h.button('የሎት መጠን').onChangeText('0,02');
  assert.match(h.text(), /0.02 ሎት · 2000 አሃድ/);
  assert.doesNotMatch(h.text(), /NaN|Tutorial funds/);
  h.store.error = 'offline';
  assert.equal(h.action().disabled, true);
  h.action().onPress();
  assert.equal(h.current().step, 'draft');
  h.store.error = '';
  const review = h.action().onPress;
  h.focus(false); review();
  assert.equal(h.current().step, 'draft');
  h.focus(true);
  h.action().onPress();
  assert.match(h.text(), /ደረጃ 2 \/ 6/);
  assert.equal(h.action().label, 'የልምምድ ግዢ ያረጋግጡ');
});
