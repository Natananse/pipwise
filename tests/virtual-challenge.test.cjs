const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const rules = load('src/lib/virtualChallenge');
const start = Date.UTC(2026,11,12,23,59,55);
const quote = (time, price = 1, at = start + time * 1000) => ({
  at, sourceTime:start+time*1000, originAt:start,
  prices:{ 'EUR/USD':price,'GBP/USD':1.28,'USD/JPY':150,'BTC/USD':68000,'SPX/USD':5100,'XAU/USD':2300,'WTI/USD':71 },
});
const { markChallenge:mark, tradeChallenge:trade, validChallenge:valid } = rules;
const fresh = options => rules.startChallenge({...rules.exampleRules,...options},quote(0));
const action = run => ({account:run.id,sequence:run.sequence,kind:'open',symbol:'EUR/USD',direction:'buy',quantity:5000});
const exit = run => ({account:run.id,sequence:run.sequence,kind:'close',id:run.wallet.positions[0].id});
const held = (run = fresh()) => trade(run,quote(0),action(run));
const norm = v => JSON.parse(JSON.stringify(v));
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
function storeFixture() {
  const map = new Map();
  let fail = '', priceSaves = 0;
  const lib = local({ './learnerStorage': {
    readLearnerData: async (scope,key) => map.get(scope+key) ?? null,
    saveLearnerData: async (scope,key,value) => { if (fail && key.startsWith(fail)) throw new Error('disk'); map.set(scope+key,value); },
  }})('src/lib/challengeStore');
  return { map, fail: v => { fail = v; }, saved: () => priceSaves,
    open: async (scope='demo') => { const instance = lib.createChallengeStore(scope,async () => { priceSaves++; }); await instance.restore(); return instance; } };
}

test('three starting balances, previews and custom rule snapshots are independent of edits',() => {
  const chosen = {...rules.exampleRules};
  const a = rules.startChallenge(chosen, quote(0));
  chosen.daily=15;
  assert.ok(Object.isFrozen(a.rules));
  assert.equal(a.rules.daily,5);
  assert.deepEqual(norm(rules.challengeLevels(a.rules,10000)),{ daily:9500, overall:9000, target:10800 });
  for (const start of [5000,10000,100000]) {
    const run=fresh({start, daily:2.5,maximum:4,target:10});
    assert.equal(run.wallet.cash,start);
    const levels=rules.challengeLevels(run.rules,start);
    assert.equal(levels.daily,start*0.975);
    assert.equal(levels.target,start*11/10);
    assert.equal(levels.overall,start*0.96);
    assert.ok(valid(run));
  }
  for (const invalid of [{daily:0},{maximum:101},{target:0.001},{start:30000},{daily:NaN}]) assert.throws(()=>fresh(invalid));
});

test('first mark at $9,500 breaches day one permanently even if a simultaneous close is requested',() => {
  const open=held();
  assert.equal(open.latest.equity,9999);
  assert.equal(open.wallet.cash,4999);
  const failure=trade(open,quote(1,0.9002),exit(open));
  assert.equal(failure.status,'failed');
  assert.equal(failure.breach.daily,9500);
  assert.equal(failure.breach.overall,null);
  assert.equal(failure.breach.at,start+1000);
  near(failure.breach.equity,9500);
  assert.equal(failure.wallet.positions.length,1);
  assert.strictEqual(mark(failure,quote(2,1.5)),failure);
  assert.strictEqual(trade(failure,quote(2,1.5),action(failure)),failure);
  assert.ok(valid(norm(failure)));
});

test('UTC rollover uses the last verified equity and includes open losses across the boundary',() => {
  const overnight = mark(held(),quote(4,1.0402));
  near(overnight.latest.equity,10200);
  const next = mark(overnight,quote(5,0.940202));
  assert.equal(next.days.length,2);
  near(next.days[1].start,10200);
  near(next.latest.equity,9700.01);
  assert.equal(next.status,'active');
  const hit=mark(next,quote(6,0.9402));
  assert.equal(hit.status,'failed');
  near(hit.breach.daily,9700);
  near(hit.breach.equity,9700);
  assert.ok(valid(norm(hit)));
});

test('paused prices at rollover and days offline preserve known equity without synthetic marks',() => {
  const pre=[1,2,3,4].reduce((run,i)=>mark(run,quote(i,1.0402)),held());
  const midnight=mark(pre,quote(4,1.0402,start+5000));
  assert.equal(midnight.days.length,2);
  assert.equal(midnight.latest.sourceTime,pre.latest.sourceTime);
  assert.equal(midnight.days[1].start,pre.latest.equity);
  const after=mark(midnight,quote(5,1,start+5000+4*86400000));
  assert.equal(after.days.length,3);
  assert.equal(after.days[2].skipped,3);
  near(after.days[2].start,10200);
  assert.equal(after.gaps,1);
  assert.equal(after.wallet.history.length,0);
  assert.ok(valid(after));
});

test('$9,000 triggers overall alone or both on one event, loss takes priority over target',() => {
  const isolated=mark(held(fresh({daily:20})),quote(1,0.8002));
  assert.equal(isolated.breach.daily,null);
  assert.equal(isolated.breach.overall,9000);
  const both=mark(held(),quote(1,0.8002));
  assert.equal(both.breach.daily,9500);
  assert.equal(both.breach.overall,9000);
  const conflict=rules.challengeOutcome(rules.exampleRules,11300,{at:start,equity:10800},10800,0);
  assert.equal(conflict.status,'failed');
  assert.equal(conflict.breach.daily,10800);
});

test('full balance with an open position cannot pass; closing at $10,800 exactly after both fees passes',() => {
  const pre=mark(held(),quote(1,1.1602));
  near(pre.latest.equity,10800);
  assert.equal(pre.status,'active');
  // 5,000 units at 1 cost $1 to open. At p the closing charge is p dollars.
  // 5,000(p - 1) - 1 - p = 800.
  const done=trade(pre,quote(2,5801/4999),exit(pre));
  assert.equal(done.status,'passed');
  assert.equal(done.wallet.positions.length,0);
  near(done.wallet.cash,10800);
  near(rules.challengeFees(done.wallet),1+5801/4999);
  assert.ok(valid(done));
  const notYet=trade(pre,quote(2,1.1602),exit(pre));
  assert.equal(notYet.status,'active');
  assert.equal(rules.challengeOutcome(rules.exampleRules,10000,{at:start,equity:10800},10800,1).status,'active');
});

test('an opening fee or closing fee can breach a floor on its own', () => {
  const entry=held(fresh({daily:0.01}));
  assert.equal(entry.status,'failed');
  assert.equal(entry.breach.daily,9999);
  const run=held();
  const before=mark(run,quote(1,0.9003));
  near(before.latest.equity,9500.5);
  const after=trade(before,quote(1,0.9003),exit(before));
  assert.equal(after.status,'failed');
  near(after.latest.equity,9499.5997);
  assert.ok(valid(after));
});

test('invalid or mismatched quotes suspend trading without a fabricated gain, loss or rollover',() => {
  const open=mark(held(),quote(1,1.02));
  for (const bad of [
    {...quote(2),prices:{}},quote(2,0),quote(2,NaN),quote(2,Infinity),quote(2,Number.MAX_VALUE),
    quote(1,1.03),quote(0),{...quote(2),originAt:0},
  ]) {
    const paused=trade(open,bad,exit(open));
    assert.ok(paused.suspended);
    assert.equal(paused.status,'active');
    assert.deepEqual(paused.latest,open.latest);
    assert.strictEqual(paused.wallet,open.wallet);
    assert.ok(valid(paused));
    const resumed=mark(paused,quote(3,1.02));
    assert.equal(resumed.suspended,undefined);
    assert.equal(resumed.gaps,1);
  }
  assert.throws(()=>rules.startChallenge(rules.exampleRules,quote(0,NaN)));
  assert.throws(()=>rules.challengeOutcome(rules.exampleRules,10000,{at:start,equity:NaN},10800,0));
});

test('a flat account still rejects stale and conflicting opening prices seen on another tab',async () => {
  const fixtures=storeFixture();
  const store=await fixtures.open();
  await store.start(rules.exampleRules,quote(0));
  const ticket=action(store.snapshot().current);
  const persisted=fixtures.map.get('demochallenge.v1');
  await store.mark(quote(1,1.05));
  await store.mark(quote(2,1.1));
  assert.equal(fixtures.map.get('demochallenge.v1'),persisted,'flat ticks do not require a disk write');
  for (const stale of [quote(1,1.05),quote(2,1.2)]) {
    await store.trade(stale,ticket);
    assert.ok(store.snapshot().current.suspended);
    assert.equal(store.snapshot().current.sequence,0);
    assert.equal(store.snapshot().current.wallet.cash,10000);
  }
  await store.trade(quote(3,1.12),ticket);
  assert.equal(store.snapshot().current.wallet.positions[0].entry,1.12);
});

test('restore rejects a recovered balance when retained marks or prior day records show a breach',() => {
  const open=held();
  const passed=trade(open,quote(2,5801/4999),exit(open));
  assert.equal(passed.status,'passed');
  const damaged=norm(passed);
  damaged.marks[1].equity=9500;
  assert.equal(valid(damaged),false);
  const later=norm(mark(open,quote(5,1)));
  later.days[0].last.equity=later.days[1].start=9300;
  assert.equal(valid(later),false);
  const dates=norm(open);
  dates.wallet.positions[0].opened=new Date(start-1).toISOString();
  assert.equal(valid(dates),false);
  assert.equal(rules.validChallengeId('vc-999999999999999999999-1234'),false);
});

test('a slow ledger restore cannot discard a breach followed by recovery on another tab', async () => {
  const initial = held();
  let resolve;
  const pending = new Promise(done => { resolve=done; });
  let latest;
  const store=local({'./learnerStorage': {
    readLearnerData:()=>pending, saveLearnerData:async (_scope,_key,value)=>{latest=JSON.parse(value);},
  }})('src/lib/challengeStore').createChallengeStore('demo',async()=>{});
  const restoration=store.restore();
  store.mark(quote(1,0.9002));
  for(let tick=2;tick<=130;tick++) store.mark(quote(tick,1.02));
  resolve(JSON.stringify({current:initial,archives:[]}));
  await restoration;
  assert.equal(store.snapshot().current.status,'failed');
  assert.equal(latest.current.breach.at,start+1000);
});

test('a restore that misses emitted prices cannot certify a run with exposure', async () => {
  const fixtures=storeFixture();
  const active=held();
  fixtures.map.set('demochallenge.v1',JSON.stringify({current:active,archives:[]}));
  const pending=local({'./learnerStorage': {
    readLearnerData:async()=>fixtures.map.get('demochallenge.v1'),
    saveLearnerData:async (_scope,key,value)=>fixtures.map.set('demo'+key,value),
  }})('src/lib/challengeStore').createChallengeStore('demo',async()=>{});
  const restoration=pending.restore();
  for(let tick=1;tick<=120;tick++) pending.mark(quote(tick,1.01));
  pending.mark(quote(121,0.8));
  pending.mark(quote(122,1.3));
  await restoration;
  const reopened=await fixtures.open();
  assert.equal(reopened.snapshot().current.status,'active');
  assert.ok(reopened.snapshot().current.suspended);
  await reopened.trade(quote(123,1.3),exit(active));
  assert.equal(reopened.snapshot().current.wallet.history.length,0);
  await reopened.archiveConfirmed(active.id);
  const report=await reopened.report(active.id);
  assert.ok(report.suspended);
  assert.ok(Object.isFrozen(report.rules));
});

test('a flat account can resume after a long read without inventing a breach or missing the rollover',async () => {
  const initial=fresh();
  const store=local({'./learnerStorage':{
    readLearnerData:async()=>JSON.stringify({current:initial,archives:[]}),
    saveLearnerData:async()=>{},
  }})('src/lib/challengeStore').createChallengeStore('demo',async()=>{});
  const pending=store.restore();
  for(let tick=1;tick<=130;tick++) store.mark(quote(tick,tick===125 ? 0.8 : 1));
  await pending;
  const run=store.snapshot().current;
  assert.equal(run.suspended,undefined);
  assert.equal(run.days.length,2);
  assert.equal(run.days[1].start,10000);
  assert.equal(run.latest.sourceTime,start+130000);
  assert.ok(valid(run));
});

test('an inactive learner cannot start the demo clock, write a delayed restore or confirm a stale ticket',async () => {
  const initial=held();
  let active=false, reads=0, writes=0;
  const store=local({'./learnerStorage':{
    readLearnerData:async()=>{reads++;return JSON.stringify({current:initial,archives:[]});},
    saveLearnerData:async()=>{writes++;},
  }})('src/lib/challengeStore').createChallengeStore('demo',async()=>{},()=>active);
  await store.restore();
  assert.equal(reads,0);
  active=true;
  const pending=store.restore();
  store.mark(quote(1,1.03));
  active=false;
  store.mark(quote(2,0.8));
  await pending;
  assert.equal(writes,0);
  assert.equal(store.snapshot().ready,false);
  active=true;
  await store.restore();
  assert.equal(store.snapshot().current.status,'active');
  assert.equal(store.snapshot().current.latest.sourceTime,start+1000);
  active=false;
  assert.throws(()=>store.trade(quote(3,1.1),exit(initial)),/no longer active/);
  await store.retry();
  assert.equal(writes,1);
});

test('duplicate event, duplicate fills and stale account IDs cannot repeat a mutation', () => {
  const first=fresh();
  const opened=held(first);
  assert.strictEqual(mark(opened,quote(0)),opened);
  assert.strictEqual(trade(opened,quote(0),action(first)),opened);
  assert.strictEqual(trade(opened,quote(2),action(fresh())),opened);
  const closed=trade(opened,quote(1),exit(opened));
  assert.strictEqual(trade(closed,quote(1),exit(opened)),closed);
  assert.equal(closed.wallet.history.length,1);
  near(closed.wallet.cash,9998);
  assert.ok(valid(norm(closed)));
});

test('the root subscriber can observe every demo tick and recover the same price stream after restore',() => {
  const {createDemoMarket} = load('src/lib/demoMarket');
  const feed = createDemoMarket({now:()=>start});
  let run = rules.startChallenge(rules.exampleRules,rules.challengeQuote(feed.getSnapshot(),start));
  run=trade(run,rules.challengeQuote(feed.getSnapshot(),start),action(run));
  let observed=0;
  const unsubscribe=feed.subscribe(()=> {
    observed++;
    run=mark(run,rules.challengeQuote(feed.getSnapshot(),start+observed*1000));
  });
  for(let i=0;i<100;i++) feed.tick();
  unsubscribe();
  assert.equal(observed,100);
  assert.equal(run.latest.sourceTime,start+100000);
  assert.ok(run.marks.length<10);
  assert.ok(valid(run));
  const cold = createDemoMarket({now:()=>start+500000});
  assert.ok(cold.restore(feed.serialize()));
  assert.strictEqual(mark(run,rules.challengeQuote(cold.getSnapshot(),start+500000)),run);
  cold.tick();
  const after=mark(run,rules.challengeQuote(cold.getSnapshot(),start+501000));
  assert.equal(after.gaps,1);
  assert.equal(after.suspended,undefined);
});

test('restart, account switching and explicitly confirmed archives keep separate records',async () => {
  const fixtures=storeFixture();
  const demo=await fixtures.open();
  await demo.start(rules.exampleRules,quote(0));
  const run=demo.snapshot().current;
  await demo.trade(quote(0),action(run));
  await demo.trade(quote(0),action(run));
  assert.equal(fixtures.saved(),2);
  const other=await fixtures.open('user-0042');
  assert.equal(other.snapshot().current,null);
  const cold=await fixtures.open();
  assert.equal(cold.snapshot().current.wallet.positions.length,1);
  assert.ok(Object.isFrozen(cold.snapshot().current.rules));
  await cold.mark(quote(1,0.9002));
  const failed=await fixtures.open();
  await failed.mark(quote(2,1.4));
  assert.equal(failed.snapshot().current.status,'failed');
  await failed.archiveConfirmed(run.id);
  await failed.start(rules.exampleRules,quote(3));
  const retry=await fixtures.open();
  assert.notEqual(retry.snapshot().current.id,run.id);
  assert.equal(retry.snapshot().current.wallet.cash,10000);
  const report=await retry.report(run.id);
  assert.equal(report.breach.daily,9500);
  await assert.rejects(other.report(run.id));
});

test('failed saves and corrupt marks never reset an account or unlock trading',async () => {
  const fixtures=storeFixture();
  const store=await fixtures.open();
  await store.start(rules.exampleRules,quote(0));
  const run=store.snapshot().current;
  fixtures.fail('challenge.');
  await store.trade(quote(0),action(run));
  assert.ok(store.snapshot().error);
  assert.throws(()=>store.trade(quote(1),exit(store.snapshot().current)));
  fixtures.fail('');
  await store.retry();
  assert.equal(store.snapshot().error,'');
  fixtures.fail('challenge.archive');
  await store.archiveConfirmed(run.id);
  assert.ok(store.snapshot().error);
  assert.equal((await fixtures.open()).snapshot().current.id,run.id);
  fixtures.fail('');
  await store.retry();
  assert.equal((await store.report(run.id)).id,run.id);
  await store.start(rules.exampleRules,quote(2));
  const book=JSON.parse(fixtures.map.get('demochallenge.v1'));
  book.current.latest.equity=1000000;
  fixtures.map.set('demochallenge.v1',JSON.stringify(book));
  const corrupt=await fixtures.open();
  assert.equal(corrupt.snapshot().ready,false);
  assert.ok(corrupt.snapshot().error);
  assert.throws(()=>corrupt.start(rules.exampleRules,quote(3)));
});
