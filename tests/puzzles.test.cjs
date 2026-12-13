const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');
const load = local();
const { initialWallet } = load('src/lib/simulator');
const { puzzles, puzzleByCode, signedUSD, optionsInOrder, puzzleCaption, publicPuzzle } = load('src/lib/puzzles');
const { emptyPractice, validPractice, startPuzzle, advance } = load('src/lib/practiceLog');
const roundTrip = data => JSON.parse(JSON.stringify(data));
test('the two fee questions run in a separate simulator and show independent reference outcomes', () => {
  for (const [code, gross, closing, total, net, labels] of [
    ['PW21', .20, .21704, .43404, -.23404, ['+$0.20', '−$0.02', '−$0.23']],
    ['PW51', .50, .21710, .43410, .06590, ['+$0.50', '+$0.07', '−$0.03']],
  ]) {
    const p = puzzleByCode(code), calc = p.calculation;
    assert.match(p.facts, /0.02% to open \+ 0.02% to close/);
    assert.deepEqual(Array.from(p.choices, c => c.label), labels);
    for (const [key, expected] of Object.entries({gross, opening:.217, closing, total, net}))
      assert.ok(Math.abs(calc[key] - expected) < 1e-8);
    assert.equal(p.choices.find(c => c.id === p.correct).label, signedUSD(calc.net));
    assert.equal(optionsInOrder(p, p.choices.map(c=>c.id).reverse()).find(c => c.id === p.correct).label, signedUSD(calc.net));
    assert.doesNotMatch(JSON.stringify(publicPuzzle(code)), /explanation|correct|feedback|calculation|net|gross/);
    assert.doesNotMatch(puzzleCaption(code), /43¢|0.434/);
  }
  assert.deepEqual(roundTrip(initialWallet), { cash:10000, positions:[], history:[] });
});
test('double tap, back, retry and restart preserve first answers, order and expanded arithmetic', () => {
  let log = startPuzzle(emptyPractice, puzzles[0]);
  assert.equal(validPractice(log), true);
  assert.equal(advance(log, 'PW21', 'another'), log);
  log = advance(log, 'PW21', 'answer', 'one');
  assert.equal(advance(log, 'PW21', 'answer', 'net'), log);
  log = roundTrip(advance(advance(log, 'PW21', 'math'), 'PW21', 'explain'));
  assert.equal(validPractice(log),true);
  assert.ok(log.attempts.PW21.math && log.attempts.PW21.explained);
  assert.equal(log.attempts.PW21.first, 'one');
  log = roundTrip(advance(log, 'PW21', 'another'));
  assert.equal(log.active, 'PW51');
  assert.equal(advance(log, 'PW21', 'another'), log);
  assert.deepEqual(log.attempts.PW51.order, ['gross','net','over']);
  log = advance(log, 'PW51', 'answer', 'net');
  log = advance(log, 'PW51', 'another');
  log = advance(advance(log, 'PW21', 'retry'), 'PW21', 'answer', 'net');
  assert.equal(log.attempts.PW21.first, 'one');
  assert.equal(log.attempts.PW21.choice, 'net');
  assert.equal(log.attempts.PW21.tries, 2);
  assert.equal(validPractice(log),true);
  const bad = roundTrip(log);
  bad.attempts.PW21.order = ['one','one','one'];
  assert.equal(validPractice(bad),false);
});
test('learner record serializes immediate actions, reports save failure and refuses to overwrite corrupt progress', async () => {
  let saved = null, offline = false;
  const { createRecord } = local({ './learnerStorage': {
    readLearnerData: async () => saved, saveLearnerData: async (_scope,_key,text) => { if (offline) throw Error(); saved = text; },
  } })('src/lib/learnerRecord');
  const create = () => createRecord('demo','practice.v1',emptyPractice,validPractice);
  const store = create();
  await store.retry();
  store.update(l => startPuzzle(l,puzzles[0]));
  offline = true;
  store.update(l => advance(l,'PW21','answer','one'));
  store.update(l => advance(l,'PW21','answer','gross'));
  await new Promise(setImmediate);
  assert.ok(store.snapshot().error);
  offline = false;
  await store.retry();
  const restarted = create();
  await restarted.retry();
  assert.equal(restarted.snapshot().value.attempts.PW21.first,'one');
  saved = '{';
  const corrupt = create();
  await corrupt.retry();
  corrupt.update(l => startPuzzle(l,puzzles[0]));
  assert.equal(corrupt.snapshot().ready,false);
  assert.equal(saved,'{');
});

test('unique offline exercises with valid options and first-attempt-only decisions', () => {
  const { dailyPuzzle,beginDaily,practiceSummary } = load('src/lib/practiceLog');
  const ids = new Set();
  const now = new Date('2026-12-12T23:59:59Z');
  for (let i=0; i<puzzles.length;i++) {
    const date = new Date(+now + 86400000*i);
    const p = dailyPuzzle(date);
    ids.add(p.id);
    assert.equal(p.choices.filter(c=>c.id === p.correct).length,1);
    assert.equal(new Set(p.choices.map(c=>c.label)).size,3);
    assert.ok(p.choices.every(c=>c.feedback.length>10) && p.lesson > 0 && p.lesson <= 83);
    assert.equal(puzzleByCode(p.id.toLowerCase()),p);
    const log = beginDaily(emptyPractice,date);
    assert.equal(log.attempts[log.active].id,p.id);
  }
  assert.equal(ids.size,puzzles.length);
  assert.ok(ids.size >= 32);
  const wait = puzzleByCode('WT11');
  assert.equal(wait.choices.find(c=>c.id === wait.correct).label,'Wait');
  const answered = advance(startPuzzle(emptyPractice, wait),wait.id,'answer',wait.correct);
  assert.equal(practiceSummary(answered).waited,true);
});

test('UTC rollover preserves unfinished daily attempt, rewards a learning day once and retains first answers', () => {
  const { dailyPuzzle,beginDaily,practiceSummary,nextDay } = load('src/lib/practiceLog');
  const now = new Date('2026-12-12T23:59:59Z');
  const later = new Date('2026-12-13T00:00:01Z');
  assert.equal(nextDay(now).toISOString(),'2026-12-13T00:00:00.000Z');
  let log = beginDaily(emptyPractice,now);
  assert.equal(beginDaily(log,later),log);
  const key = log.active;
  const p = dailyPuzzle(now);
  const wrong = p.choices.find(c=>c.id !== p.correct).id;
  log = advance(log,key,'answer',wrong,later);
  log = advance(advance(log,key,'retry'),key,'answer',p.correct,later);
  assert.equal(log.attempts[key].first,wrong);
  log = beginDaily(roundTrip(log),later);
  assert.notEqual(log.active,key);
  log = advance(log,log.active,'answer',dailyPuzzle(later).correct,later);
  assert.equal(beginDaily(log,later),log);
  assert.equal(validPractice(log),true);
  assert.deepEqual(roundTrip(practiceSummary(log).days),['2026-12-13']);
  assert.equal(practiceSummary(log).daily,2);
  assert.equal(practiceSummary(log).correct,1);
  const later2 = new Date('2026-12-14T00:00:01Z');
  log = beginDaily(log,later2);
  log = advance(log,log.active,'answer',dailyPuzzle(later2).correct,later2);
  assert.equal(practiceSummary(log).best,2);
});

test('event counts deduplicate first answers, retries, shares and editable reflections, public report excludes private values', () => {
  const { learningEvents, learningReport, earnedProgress } = load('src/lib/learningEvents');
  let log = advance(startPuzzle(emptyPractice,puzzles[0]),'PW21','answer','net');
  log = advance(advance(log,'PW21','explain'),'PW21','shared');
  log = advance(log,'PW21','shared');
  log = advance(log,'PW21','retry');
  log = advance(log,'PW21','answer','one');
  log = advance(log,'PW21','another');
  log = advance(log,'PW51','answer','net');
  const history = [{ id:'private-trade', journal:{ answer:'yes', note:'SECRET-XYZ' } }];
  const events = learningEvents(log,[...history,...history]);
  assert.equal(events.size,9);
  assert.ok(events.has('share_sheet_opened/PW21') && events.has('first_trade_closed'));
  assert.ok(earnedProgress(log,history).earned.includes('First review'));
  assert.equal(earnedProgress(log,[]).earned.includes('First review'),false);
  assert.equal(learningReport(emptyPractice),null);
  const report = learningReport({...log,history, wallet: { cash:125.66 }, email:'me@example.org'});
  assert.match(report,/2 simulated exercises/);
  assert.doesNotMatch(report,/SECRET|private|125|example|2026|\$/);
});

test('only a valid public puzzle code survives setup and a cold restart, recovery data cannot be stored', async () => {
  const map = new Map();
  const storage = { __esModule: true, default: { getItem:async k=>map.get(k), setItem:async(k,v)=>map.set(k,v), removeItem:async k=>map.delete(k) } };
  const open = () => local({'@react-native-async-storage/async-storage':storage})('src/lib/pendingPuzzle');
  const link = open();
  link.rememberCode('code=RECOVERY-SENSITIVE');
  assert.equal(await link.pendingCode(),undefined);
  link.rememberCode(' wt11 ');
  assert.equal(await link.pendingCode(),'WT11');
  const restarted = open();
  assert.equal(await restarted.pendingCode(),'WT11');
  await restarted.clearCode('WR81');
  assert.equal(await restarted.pendingCode(),'WT11');
  await restarted.clearCode('WT11');
  assert.equal(map.size,0);
});

test('a UTC learning day combines practice, reflection and course without duplicates or invented legacy dates',()=>{
  const { earnedProgress } = load('src/lib/learningEvents');
  const now = new Date('2026-12-12T16:30:00Z');
  const log = advance(startPuzzle(emptyPractice,puzzles[0],now),'PW21','answer','net',now);
  const history = [{id:'t1', journal:{answer:'changed',reviewedAt:'2026-12-12T21:00:00Z'}},{id:'t2'}];
  const progress = earnedProgress(log,history,['2026-12-11','2026-12-12']);
  assert.equal(progress.best,2);
  assert.equal(progress.days.length,2);
  assert.equal(progress.completed,1);
});

test('the puzzle route waits for all setup answers and never consumes a code during recovery',async()=>{
  const effects = [], cleared = [], routes = [];
  let value = emptyPractice;
  const react = {createElement:()=>null,useEffect:fn=>effects.push(fn)};
  const session = {ready:true,onboarded:true,demo:true};
  const workspace = {loaded:true,onboardingVersion:0,preferences:{complete:false}};
  const screen = local({
    react:{ __esModule:true, default:react, ...react },'expo-router':{useLocalSearchParams:()=>({code:'PW51'}),router:{replace:route=>routes.push(route)}},
    '../components/design':{},'../components/reference':{},
    '../lib/learnerRecords':{useLearnerRecord:()=>({ready:true,update:fn=>{value=fn(value);}})},
    '../lib/pendingPuzzle':{clearCode:async code=>cleared.push(code)},
    '../lib/onboarding':{hasCompleteOnboardingAnswers:pref=>pref.complete},
    '../lib/workspace':{CURRENT_ONBOARDING_VERSION:1,useWorkspace:()=>workspace},
    '../lib/session':{useSession:()=>session},
  })('src/app/puzzle').default;
  const render = async()=> {screen();effects.pop()();await new Promise(setImmediate);};
  await render();
  workspace.onboardingVersion=1;
  await render();
  workspace.preferences.complete=true;
  session.passwordRecovery=true;
  await render();
  assert.equal(value,emptyPractice);
  assert.equal(cleared.length,0);
  session.passwordRecovery=false;
  await render();
  assert.equal(value.active,'PW51');
  assert.deepEqual(cleared,['PW51']);
  assert.equal(routes[0].pathname,'/(tabs)/analyse');
});
