const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { local } = require('./support/local.cjs');
const replay = local()('src/lib/replay');
const metadata = { symbol: 'EUR/USD', timeframe: '1m', timezone: 'UTC', source: 'Synthetic test' };
const start = Date.UTC(2026, 0, 5, 9);
const rows = () => Array.from({ length: 65 }, (_, i) => ({ time: start + i * 60000, open: 1.085, high: 1.0851, low: 1.0849, close: 1.085 }));
const sample = fs.readFileSync('docs/fixtures/replay-synthetic-eurusd-1m.csv', 'utf8');
const data = (overrides = {}, meta = metadata) => replay.importReplay(JSON.stringify(Object.assign(rows(), overrides)), meta);
const buy = { action:'buy', quantity:1000, reason:'Test the range' };
const auto = { ...buy, automatic:true, stopLoss:1.0845, takeProfit:1.0855 };
const hold = { action:'hold', reason:'My rule still holds' };
const close = { action:'close', reason:'End of test' };
const norm = x => JSON.parse(JSON.stringify(x));
function play(source, ...choices) {
  let log = replay.emptyLog(source);
  for (const choice of choices) log = replay.decideReplay(log, replay.replayFrame(source, log), choice);
  return replay.replayFrame(source, log);
}

test('CSV sample and fixed-offset JSON use declared provenance, actual UTC open and completed periods', () => {
  const f = replay.importReplay(sample, metadata);
  assert.equal(f.simulated, false);
  assert.equal(f.candles.length, 65);
  assert.equal(f.candles[0].time, start);
  assert.equal(replay.simulatedReplay().simulated, true);
  const offset = rows().map(x => ({ ...x, time:new Date(x.time+10800000).toISOString().replace('Z','+03:00') }));
  const json = JSON.stringify({candles:offset});
  assert.equal(replay.importReplay(json, {...metadata,timezone:'+03:00'}).candles[0].time, start);
  assert.throws(() => replay.importReplay(json, metadata), /row 1/);
  assert.throws(() => replay.importReplay(sample, metadata, start + 64 * 60000), /Incomplete.*row 65/);
  for (const key of Object.keys(metadata)) assert.throws(() => replay.importReplay(sample, { ...metadata, [key]:'' }));
  assert.throws(() => replay.importReplay('a'.repeat(1024*1024+1), metadata), /1 MB/);
});

test('historical 12-digit milliseconds and seconds import to the same calendar date', () => {
  const before2001 = Date.UTC(2000, 0, 1);
  for (const divisor of [1, 1000]) {
    const candles = rows().map((row, i) => ({ ...row, time: (before2001 + i * 60000) / divisor }));
    const imported = replay.importReplay(JSON.stringify(candles), metadata);
    assert.equal(imported.candles[0].time, before2001);
    assert.equal(imported.candles[64].time, before2001 + 64 * 60000);
  }
});

test('fail at first invalid data row without sorting, repairing prices, guessing timezone or filling gaps', () => {
  for (const [patch, pattern] of [
    [{time:start},/Duplicate.*row 2/], [{time:start-1},/Out-of-order.*row 2/],
    [{time:start+120000},/gap.*row 2/], [{time:start+30000},/Overlapping.*row 2/],
    [{time:'2026-01-05T09:01:00'},/timestamp.*row 2/], [{time:'2026-02-30T09:01:00Z'},/timestamp.*row 2/],
    [{low:4},/OHLC.*row 2/], [{high:1},/OHLC.*row 2/], [{close:'NaN'},/OHLC.*row 2/],
    [{close:'Infinity'},/OHLC.*row 2/], [{open:'0x10'},/OHLC.*row 2/],
  ]) assert.throws(() => data({1:{ ...rows()[1], ...patch }}),pattern);
  const csv = sample.split('\n');
  csv[5] += ',more';
  assert.throws(() => replay.importReplay(csv.join('\n'), metadata), /row 5/);
  csv[2] = csv[2].replace(/,[^,]+$/,',bad');
  assert.throws(() => replay.importReplay(csv.join('\n'), metadata), /row 2/);
  assert.throws(() => data({
    1: { ...rows()[1], low: 1e-11 },
    2: { ...rows()[2], high: 0 },
  }), /price.*row 2/i);
});

test('identical visible histories produce identical chart, readout, metrics, wallet, indicators and coaching across different futures', () => {
  const first = data();
  const second = data({60:{...rows()[60], high:200, close:100}});
  const watch = Array(20).fill(replay.watchDecision);
  const a = play(first, ...watch), b = play(second, ...watch);
  assert.equal(a.events.length, 1);
  assert.equal(a.events[0].decision.repeat, 20);
  assert.equal(a.candles.length, 60);
  assert.equal(a.indicators.rsi14, 50);
  assert.equal(a.clock, start+3600000);
  assert.deepEqual(norm(a), norm(b));
  assert.notDeepEqual(norm(play(first,...watch,replay.watchDecision)), norm(play(second,...watch,replay.watchDecision)));
});

test('entry and manual close use next revealed opens, reserve collateral and charge exactly both sides', () => {
  const f = replay.importReplay(sample, metadata);
  assert.throws(() => play(f, {...buy,reason:' '}), /reason/);
  assert.throws(() => play(f, close));
  const open = play(f, buy).wallet;
  assert.equal(open.position.entry, 1.085);
  assert.equal(open.cash, 8914.783);
  assert.ok(Math.abs(open.equity - 9999.983) < 1e-9);
  const final = play(f,buy,close);
  assert.equal(final.events.at(-1).exit,1.08520);
  assert.equal(replay.replayFee(final.events.at(-1).entryFee),'$0.21700');
  assert.equal(replay.replayFee(final.events.at(-1).exitFee),'$0.21704');
  assert.equal(replay.replayFee(final.wallet.fees),'$0.43404');
  assert.ok(Math.abs(final.wallet.fees - 0.43404) < 1e-10);
  assert.ok(Math.abs(final.wallet.realized + 0.23404) < 1e-10);
  assert.equal(final.wallet.closed,1);
  assert.equal(final.wallet.cash, final.wallet.equity);
  assert.equal(play(f).wallet.cash,10000);
});

test('replay full allocation respects the one-rounding-unit tolerance of the regular order engine', () => {
  const price = 1.0852;
  const flat = { open: price, high: price, low: price, close: price };
  const source = data({39: {...rows()[39], ...flat}, 40: {...rows()[40], ...flat}});
  const order = { ...buy, quantity: 10000 / (price * 1.0002) };
  const wallet = play(source, order).wallet;
  assert.equal(wallet.cash, 0);
  assert.ok(Math.abs(wallet.equity - 10000 / 1.0002) < 1e-8);
  assert.throws(() => play(source, { ...order, quantity:order.quantity + 1 }), /Insufficient/);
});

test('manual targets stay open, opted-in exits respect gaps and uncertain within-bar order', () => {
  const both = {...rows()[40], low:1.08, high:1.09};
  const f = data({40:both});
  assert.ok(play(f,{...auto,automatic:false}).wallet.position);
  const uncertain = play(f,auto);
  assert.equal(uncertain.wallet.ambiguous,1);
  assert.equal(uncertain.wallet.closed,0);
  assert.equal(uncertain.wallet.cash,10000);
  assert.equal(uncertain.wallet.fees,0);
  assert.match(uncertain.events[0].message,/Ambiguous/);
  const gapped = {...both, open:1.081};
  const gap = data({41:{...gapped,time:rows()[41].time}});
  assert.equal(play(gap,auto,hold).events.at(-1).exit,1.081);
  assert.equal(play(gap,{...auto,action:'sell',stopLoss:1.0855,takeProfit:1.0845},hold).events.at(-1).exit,1.081);
  const refused = play(data({40:gapped}),auto);
  assert.match(refused.events[0].message,/Skipped/);
  assert.equal(refused.wallet.fees,0);
  assert.equal(play(data({40:{...rows()[40], high:1.0855}}),auto).events[0].exit,1.0855);
  assert.throws(() => play(gap,buy,replay.watchDecision));
});

test('a saved pending decision survives restart without a second fee, file data stays separate and local', async () => {
  const store = new Map();
  let fail = false, dataWrites = 0;
  const api = local({'./learnerStorage': {
    readLearnerData: async (s,k) => store.get(s+k) ?? null,
    saveLearnerData: async (s,k,v) => { if (fail) throw Error('disk full'); if (k.includes('data')) dataWrites++; store.set(s+k,v); },
  }})('src/lib/replaySession');
  const initial = await api.replaceReplay('demo',replay.importReplay(sample,metadata));
  const moved = await api.saveReplayStep('demo',initial,buy);
  const resumed = await api.restoreReplay('demo');
  assert.deepEqual(norm(resumed),norm(moved));
  const savedSource = store.get('demoreplay.data.v1');
  store.delete('demoreplay.data.v1');
  await assert.rejects(api.restoreReplay('demo'), /missing source/);
  store.set('demoreplay.data.v1', savedSource);
  assert.equal((await api.restoreReplay('user')).frame.wallet.position,null);
  assert.equal(dataWrites,1);
  fail = true;
  await assert.rejects(api.saveReplayStep('demo', resumed,close), /disk full/);
  assert.deepEqual(norm(await api.restoreReplay('demo')),norm(resumed));
  fail = false;
  const restart = await api.saveReplayStep('demo', resumed,'restart');
  assert.equal(restart.frame.wallet.equity,10000);
  await api.saveReplayStep('demo',restart,buy);
  await api.replaceReplay('demo');
  assert.equal((await api.restoreReplay('demo')).frame.events.length,0);
  assert.equal((await api.restoreReplay('demo')).data.simulated,true);
});

test('tampered persisted decisions cannot select impossible actions or reveal past the available data', () => {
  const f = data();
  assert.throws(() => replay.replayFrame(f, {id:f.id,decisions:[{...buy,repeat:8}]}));
  assert.throws(() => replay.replayFrame(f, {id:f.id,decisions:[{...replay.watchDecision,repeat:26}]}));
  assert.throws(() => play(f,...Array(26).fill(replay.watchDecision)));
  assert.throws(() => replay.checkReplay({...f,candles:[]}));
});

test('a restart, new import or later decision cannot be overwritten by a stale or cross-learner session', async () => {
  const store = new Map();
  const api = local({'./learnerStorage': {
    readLearnerData: async (s,k) => store.get(s+k) ?? null,
    saveLearnerData: async (s,k,v) => store.set(s+k,v),
  }})('src/lib/replaySession');
  const original = replay.importReplay(sample, metadata);
  const first = await api.replaceReplay('demo', original);
  await assert.rejects(api.saveReplayStep('other', first, buy), /reopen/i);
  assert.equal(store.has('otherreplay.steps.v1'), false);
  const [opened, delayed] = await Promise.allSettled([
    api.saveReplayStep('demo', first, buy),
    api.saveReplayStep('demo', first, replay.watchDecision),
  ]);
  assert.equal(opened.status, 'fulfilled');
  assert.equal(delayed.status, 'rejected');
  assert.equal((await api.restoreReplay('demo')).frame.wallet.position.entry, 1.085);
  const restarted = await api.saveReplayStep('demo', opened.value, 'restart');
  await assert.rejects(api.saveReplayStep('demo', opened.value, close), /reopen/i);
  const traded = await api.saveReplayStep('demo', restarted, buy);
  await assert.rejects(api.replaceReplay('demo', undefined, restarted), /reopen/i);
  await api.replaceReplay('demo', original);
  assert.equal((await api.restoreReplay('demo')).frame.events.length, 0, 'importing the same source starts fresh');
  await assert.rejects(api.saveReplayStep('demo', traded, close), /reopen/i);
  assert.equal((await api.restoreReplay('demo')).frame.wallet.cash, 10000);
});
