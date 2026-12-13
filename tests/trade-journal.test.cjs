const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const { tradeNumbers, tradeExplanation, filterJournal, weeklyReview } = load('src/lib/tradeJournal');
const { isSavedWallet } = load('src/lib/walletPersistence');
const { openOrder, initialWallet } = load('src/lib/simulator');
const { assets } = load('src/lib/market');
const now = Date.UTC(2026, 11, 10, 12);
const ago = ms => new Date(now - ms).toISOString();
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' vs ' + expected);
const position = {
  id: 'fixture', symbol: 'EUR/USD', quantity: 1000, direction: 'buy', pricingSource: 'moving-demo-v1',
  opened: ago(90000), closed: ago(0), entry: 1.085, exit: 1.0852, fee: .217, exitFee: .21704, pnl: -.23404,
  entryPlan: { reason: 'first move', plannedExit: 'end of day', quantity: 1000, lossLimit: .2 },
};
const journal = answer => ({ note: 'My private note', emotion: 'Curious', answer, reviewedAt: ago(0) });
const plain = value => JSON.parse(JSON.stringify(value));

test('fee puzzle arithmetic, both fees, timing, manual loss limit and exercise come from the recorded fills', () => {
  const result = tradeExplanation(position);
  closeTo(result.gross, .2);
  closeTo(result.fees, .43404);
  closeTo(result.net, -.23404);
  assert.equal(result.seconds, 90);
  assert.equal(result.overLimit, true);
  assert.equal(result.feeReversal, true);
  assert.equal(result.next.number, 67);
  assert.equal(result.movement, 'The price move earned $0.20 before fees.');
  assert.equal(result.impact, 'Fees totaled $0.43, so the final result was a $0.23 loss.');
  assert.deepEqual(plain(result.facts), { side: 'buy', result: 'fees-reversed-gain' });
  assert.equal(tradeNumbers({ ...position, entryPlan: { ...position.entryPlan, lossLimit: .23404 } }).overLimit, false);
});

test('a USD/JPY short converts yen at exit, flat price and fee-only losses stay distinct from break-even', () => {
  const short = tradeExplanation({ ...position, symbol: 'USD/JPY', direction: 'sell', fee: .2, exitFee: .2,
    entry: 150, exit: 149, pnl: 6.311409395973154 });
  closeTo(short.gross, 6.711409395973154);
  assert.equal(short.next.number, 72);
  assert.equal(short.facts.result, 'gain-after-fees');
  const fixed = { ...position, pricingSource: undefined, exit: 1.085, exitFee: .217, pnl: -.434 };
  assert.equal(tradeExplanation(fixed).facts.result, 'fees-only');
  assert.equal(tradeExplanation({ ...fixed, entry: 1, exit: 1.5, quantity: 1, fee: .25, exitFee: .25, pnl: 0 }).facts.result, 'break-even');
  const losing = { ...position, exit: 1.084, exitFee: .2168, pnl: -1.4338 };
  assert.equal(tradeExplanation(losing).facts.result, 'loss-before-fees');
  assert.equal(tradeExplanation(losing).next.number, 73);
  assert.equal(tradeExplanation({ ...losing, journal: journal('changed'), entryPlan: undefined }).next.number, 74);
});

test('legacy and inconsistent records never invent missing fees, dates, verified arithmetic or provider facts', () => {
  const legacy = { ...position, pricingSource: undefined, exit: undefined, exitFee: undefined, opened: ago(-1000) };
  const result = tradeExplanation(legacy);
  assert.equal(result.net, -.23404);
  for (const key of ['seconds', 'gross', 'fees', 'facts']) assert.equal(result[key], null, key);
  assert.match(result.movement, /unavailable/);
  assert.equal(result.feeReversal, false);
  assert.equal(tradeExplanation({ ...position, pnl: 5 }).facts, null);
  assert.throws(() => tradeNumbers({ ...position, closed: undefined }), /closed/);
  const week = weeklyReview([position, legacy], now);
  assert.equal(week.fees, null);
  assert.equal(week.unknownFees, 1);
  assert.equal(week.adherence, null);
  assert.equal(week.missing, 2);
  assert.equal(weeklyReview([], now).next, null);
});

test('weekly rolling window includes now and excludes future and exactly seven-day-old trades, with separate answered denominator', () => {
  const rows = ['yes', 'yes', 'changed', 'none', 'skip', undefined].map((answer, index) => ({
    ...position, closed: ago(index * 86400000), journal: answer ? journal(answer) : undefined,
    entryPlan: index < 2 ? position.entryPlan : undefined,
  }));
  const result = weeklyReview([...rows, { ...position, closed: ago(-1) }, { ...position, closed: ago(7 * 86400000) }], now);
  assert.equal(result.count, 6);
  closeTo(result.net, -1.40424);
  closeTo(result.fees, 2.60424);
  assert.equal(result.adherence, 50);
  assert.equal(result.answered, 4);
  assert.equal(result.kept, 2);
  assert.equal(result.changed, 1);
  assert.equal(result.none, 1);
  assert.equal(result.skipped, 1);
  assert.equal(result.missing, 1);
  assert.equal(result.exceeded, 2);
  assert.equal(result.feeReversals, 6);
  assert.equal(result.next.number, 67);
});

test('search and filters combine observed costs and limits with voluntary feelings and answers', () => {
  const history = [position, ...['yes', 'changed', 'none', 'skip'].map(answer => ({ ...position, journal: journal(answer) }))];
  for (const [query, filter, expected] of [
    ['EUR/usd', 'All', 5], [' BUY ', 'Over limit', 5], ['Curious', 'Fees reversed gain', 4], ['first move', 'Missing', 1],
    ['end of day', 'No plan', 1], ['private', 'Changed plan', 1], ['private', 'Kept plan', 1], ['', 'Skipped', 1], ['angry', 'All', 0],
  ]) assert.equal(filterJournal(history, query, filter).length, expected, query + ' ' + filter);
});

test('saved history validates the original size, limits and reflection without requiring legacy journal fields', () => {
  const valid = row => isSavedWallet({ cash: 9999, history: [row], positions: [] });
  assert.equal(valid(position), true);
  assert.equal(valid({ ...position, entryPlan: undefined }), true);
  for (const patch of [{ quantity: 1001 }, { lossLimit: -1 }, { lossLimit: Infinity }, { reason: 'a'.repeat(281) }])
    assert.equal(valid({ ...position, entryPlan: { ...position.entryPlan, ...patch } }), false);
  for (const patch of [{ answer: 'other' }, { note: 'a'.repeat(1001) }, { emotion: [] }, { reviewedAt: 'unknown' }])
    assert.equal(valid({ ...position, journal: { ...journal('changed'), ...patch } }), false);
  assert.throws(() => openOrder(initialWallet, assets[0], 'buy', 1, undefined, undefined, {
    pricingSource: 'moving-demo-v1', entryPlan: { reason: 'a', plannedExit: '', lossLimit: NaN },
  }), /loss limit/);
});

function mount(p = position) {
  let cursor = 0, selected = p.id, fail = false;
  const slots = [], saves = [], routes = [];
  const react = {
    createElement: (type, props, ...children) => typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children },
    useMemo: calculate => calculate(),
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useState(initial) {
      const key = cursor++;
      if (!(key in slots)) slots[key] = initial;
      return [slots[key], next => { slots[key] = typeof next === 'function' ? next(slots[key]) : next; }];
    },
  };
  react.default = react;
  const { TradeJournal } = local({
    react, 'react-native': { View: 'View' }, './TradeCoach': { TradeCoach: 'TradeCoach' },
    'expo-router': { router: { push: location => routes.push(location) } },
    './design': { AppButton: 'Button', AppInput: 'Input', Label: 'Label', Chip: 'Chip', ErrorState: 'ErrorState' },
    '../lib/workspace': { useWorkspace: () => ({ saveJournal: async (id, reflection) => {
      saves.push({ id, reflection });
      if (fail) throw new Error('disk full');
      p = { ...p, journal: reflection || undefined, entryPlan: reflection ? p.entryPlan : undefined };
    } }) },
  })('src/components/TradeJournal');
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : !node || typeof node !== 'object' ? [] : [node, ...nodes(node.children)];
  const render = () => {
    cursor = 0;
    return nodes(TradeJournal({ history: [p], reviewId: selected, onSelect: id => { selected = id; } }));
  };
  const action = label => render().find(node => node.label === label)?.onPress;
  const text = () => render().filter(node => node.type === 'Label').map(node => node.children.join('')).join(' ');
  return { action, render, saves, text, routes, fail: value => { fail = value; } };
}

test('expanded arithmetic keeps sub-cent losses and both fees without floating-point noise', () => {
  const entry = 1.08485, exit = 1.08480, quantity = 100;
  const fee = entry * quantity * .0002, exitFee = exit * quantity * .0002;
  const pnl = (exit - entry) * quantity - fee - exitFee;
  const trade = Object.freeze({ ...position, entryPlan: undefined, entry, exit, quantity, fee, exitFee, pnl });
  const h = mount(trade);
  h.action('Show arithmetic')();
  const lines = h.render().filter(node => node.type === 'Label').map(node => node.children.join(''));
  assert.ok(lines.includes('(1.0848 − 1.08485) × 100 ≈ -0.005'));
  assert.ok(lines.includes('-0.005 − 0.021697 − 0.021696 ≈ -0.048393 USD'));
  assert.equal(tradeNumbers(trade).net, pnl);
});

test('a real journal entry shows offline receipt, arithmetic, learning route and safe editable reflection without automatic trades', async () => {
  const h = mount();
  assert.match(h.text(), /Actual exit 1.08520/);
  assert.match(h.text(), /Did you follow your plan\?/);
  assert.match(h.text(), /price move earned \$0.20/);
  assert.doesNotMatch(h.text(), /0.21704/);
  h.action('Show arithmetic')();
  assert.match(h.text(), /0.2 − 0.217 − 0.21704 ≈ -0.23404 USD/);
  h.action('Try the two-pip fee challenge')();
  assert.deepEqual(plain(h.routes), [{ pathname: '/puzzle', params: { code: 'PW21' } }]);
  h.action('I changed it')();
  h.action('Curious')();
  h.render().find(n => n.label === 'Private note (optional)').onChangeText('keep local');
  const save = h.action('Save reflection');
  await Promise.all([save(), save()]);
  assert.deepEqual(plain(h.saves), [{ id: 'fixture', reflection: { answer: 'changed', note: 'keep local', emotion: 'Curious' } }]);
  assert.deepEqual(plain(h.render().find(n => n.type === 'TradeCoach').facts), { result: 'fees-reversed-gain', side: 'buy' });
  h.action('Delete journal entry')();
  assert.equal(h.saves.length, 1);
  h.fail(true);
  await h.action('Confirm deletion')();
  assert.equal(h.render().find(n => n.type === 'ErrorState').message, 'disk full');
  h.fail(false);
  await h.action('Confirm deletion')();
  assert.equal(h.saves.at(-1).reflection, null);
  assert.doesNotMatch(h.text(), /first move/);
  h.action('Weekly review and journal')();
  assert.match(h.text(), /Weekly review/);
  assert.equal(h.action('Delete journal entry'), undefined);
});
