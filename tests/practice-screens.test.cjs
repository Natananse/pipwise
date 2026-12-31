const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { local } = require('./support/local.cjs');

function replayHarness(pickChartUpload) {
  const workspace = { storageScope: 'demo', loaded: true, milestones: [], update(patch) { Object.assign(workspace,patch); workspace.milestones.push(patch); } };
  const slots = [], effects = [], timers = new Map(), saved = [];
  let index = 0, listener, tree, id = 0, focused = true;
  const changed = (slot, deps) => !slot || deps.some((d,i) => slot.deps[i] !== d);
  const react = {
    createElement(type,props,...children) { return {type,props:props||{},children}; },
    useState(initial) {
      const i=index++;
      if (!(i in slots)) slots[i]=typeof initial==='function' ? initial() : initial;
      return [slots[i], next=> {slots[i]=typeof next==='function'?next(slots[i]):next;}];
    },
    useRef(value) { return react.useState({current:value})[0]; },
    useCallback(fn,deps) {
      const i=index++;
      if (changed(slots[i],deps)) slots[i]={fn,deps};
      return slots[i].fn;
    },
    useEffect(fn,deps) {
      const i=index++;
      if (changed(slots[i],deps)) effects.push(()=>{ slots[i]?.cleanup?.(); slots[i]={deps,cleanup:fn()}; });
    },
  };
  react.default=react;
  const AppState={ currentState:'active', addEventListener(_kind,cb){listener=cb;return {remove:()=>{listener=undefined;}};} };
  const load=local({
    react, 'react-native':{AppState,useWindowDimensions:()=>({height:610}),View:'view'},
    'expo-router':{useFocusEffect:cb=>react.useEffect(()=>focused?cb():undefined,[cb,focused])},
    './design': {Chip:'chip',Label:'label',Row:'row',IconButton:'button',AppInput:'input'},
    '../components/design': {AppButton:'button',Chip:'chip',Label:'label',Row:'row',Sheet:'sheet',ConfirmationDialog:'confirm'},
    '../components/PracticeScreen':{PracticeScreen:'page',PracticeAction:'button'},
    '../components/reference':{ReferenceCard:'card'}, '../components/TradingChart':{TradingChart:'chart'},
    '../lib/chartUploads':{pickChartUpload}, '../lib/workspace':{useWorkspace:()=>workspace},
    './learnerStorage':{
      readLearnerData:async()=>null, saveLearnerData:async(_scope,_key,raw)=>{saved.push(JSON.parse(raw));},
    },
  },{setTimeout(fn,ms){const key=++id;timers.set(key,{ms,fn});return key;},clearTimeout:key=>timers.delete(key)});
  const screen=load('src/app/replay').default;
  const render=()=>{
    index=0;
    tree=screen();
    const sheet=find(n=>n.type==='sheet' && n.props.visible && ['Local replay','Before the next candle'].includes(n.props.title));
    if (sheet) {
      const form=sheet.children[0];
      sheet.children=[form.type(form.props)];
    }
    effects.splice(0).forEach(fn=>fn());
  };
  const find=(check,node=tree)=>{
    if(!node||typeof node!=='object')return;
    if(check(node))return node;
    for(const child of Array.isArray(node)?node:node.children){
      if (child == null) continue;
      const result=find(check,child);
      if(result)return result;
    }
  };
  return {
    saved,timers,workspace,
    async settle(){for(let i=0;i<15;i++){await Promise.resolve();render();}},
    lots(){return find(n=>n.type?.name==='LotControls')?.props;},
    chart(){return find(n=>n.type==='chart').props.external;},
    button(label){return find(n=>n.props?.label===label)?.props;},
    press(label){const button=find(n=>n.props?.label===label);assert.ok(button,label);assert.ok(!button.props.disabled);button.props.onPress();},
    tick(){const [key,task]=[...timers][0];timers.delete(key);task.fn();},
    app(state){AppState.currentState=state;listener?.(state);},
    focus(value){focused=value;},
  };
}

test('replay controls pass visible bars only, persist once per tap and stop playback when paused, blurred or backgrounded',async()=>{
  const app=replayHarness(); await app.settle();
  assert.equal(app.chart().candles.length,40);
  assert.equal(app.chart().forming,false);
  app.press('Next candle');app.press('Next candle');
  assert.equal(app.chart().candles.length,40,'wait for persistence');
  await app.settle();
  assert.equal(app.saved.length,1);
  assert.equal(app.chart().candles.length,41);
  app.press('Play');await app.settle();
  assert.equal(app.timers.size,1);
  app.press('4×');await app.settle();
  assert.equal([...app.timers.values()][0].ms,400);
  app.tick();await app.settle();
  assert.equal(app.chart().candles.length,42);
  assert.equal(app.saved.at(-1).decisions[0].repeat,2);
  app.press('Pause');await app.settle();
  assert.equal(app.timers.size,0);
  app.press('Play');await app.settle();
  app.app('background');await app.settle();app.app('active');await app.settle();
  assert.equal(app.timers.size,0);
  app.press('Play');await app.settle();
  app.focus(false);await app.settle();app.focus(true);await app.settle();
  assert.equal(app.timers.size,0);
  assert.equal(app.chart().candles.length,42);
});

test('replay enforces lot steps, cash and both automatic levels before revealing a candle',async()=>{
  const app=replayHarness();
  await app.settle();
  app.press('Record a decision'); await app.settle();
  app.press('Buy'); await app.settle();
  app.button('Why this decision?').onChangeText('Practice');
  app.lots().onChange('0.015'); await app.settle();
  assert.equal(app.button('Save decision and reveal').disabled,true);
  app.lots().onChange('1.00'); await app.settle();
  assert.equal(app.button('Save decision and reveal').disabled,true);
  app.lots().onChange('0,01'); await app.settle();
  app.press('Automatic exits'); await app.settle();
  assert.equal(app.button('Save decision and reveal').disabled,true);
  assert.equal(app.chart().candles.length,40);
  assert.equal(app.saved.length,0);
  app.press('Manual'); await app.settle();
  app.press('Save decision and reveal'); await app.settle();
  assert.equal(app.saved[0].decisions[0].quantity,1000);
  assert.equal(app.chart().candles.length,41);
});

test('replay milestone is recorded once, only after the last candle is saved', async () => {
  const app = replayHarness();
  await app.settle();
  for (let i = 0; i < 120 && app.button('Next candle'); i++) {
    assert.equal(app.workspace.milestones.length, 0);
    app.press('Next candle');
    await app.settle();
  }
  assert.equal(app.workspace.milestones.length, 1);
  assert.equal(app.workspace.completedReplay, true);
  assert.equal(app.button('Next candle'), undefined);
});

test('cancel keeps a selected local replay file, failed replacement cannot submit the older file', async () => {
  let picks=0;
  const app=replayHarness(async options=>{
    assert.equal(options.allowImages,false);
    if (++picks===1) return {name:'test.csv',text:'time,open,high,low,close'};
    if (picks===2) return null;
    throw Error('Cannot read this file.');
  });
  const replace='Replace replay with this file';
  await app.settle();
  app.press('Import CSV or JSON');
  await app.settle();
  assert.equal(app.button(replace).disabled,true);
  app.press('Choose CSV or JSON');
  await app.settle();
  assert.equal(app.button(replace).disabled,false);
  app.press('Choose a different file');
  await app.settle();
  assert.equal(app.button(replace).disabled,false);
  app.press('Choose a different file');
  await app.settle();
  assert.equal(app.button(replace).disabled,true);
  assert.equal(app.button('Clear selected data'),undefined);
  assert.equal(app.saved.length,0);
  assert.equal(app.chart().candles.length,40);
});

test('challenge screens show the disclaimer, editable preset, controls, exact breach evidence and final recap',()=>{
  let current=null;
  const wrap=({children})=>React.createElement('div',null,children);
  const textButton=({label})=>React.createElement('button',null,label);
  const load=local({
    react:{...React,default:React}, 'react-native':{View:wrap}, 'expo-router':{useFocusEffect(){}},
    '../lib/workspace':{useWorkspace:()=>({language:'en'})},
    './design':{Chip:textButton,Label:wrap,Row:wrap,IconButton:textButton,AppInput:textButton},
    '../components/design':{AppButton:textButton,Chip:textButton,Label:wrap,Row:wrap,ErrorState:({message})=>message,AppInput:textButton,Sheet:()=>null,ConfirmationDialog:()=>null},
    '../components/PracticeScreen':{PracticeScreen:({title,children})=>React.createElement('div',null,title,children),PracticeAction:textButton},
    '../components/reference':{ReferenceCard:wrap,referenceColors:{}},
    '../lib/demoMarketProvider':{useDemoMarket:()=>({ready:true,paused:false,quotes:current.latest.prices})},
    '../lib/virtualChallengeProvider':{useVirtualChallenge:()=>({current,ready:true,archives:[],store:{}})},
  });
  const app=load('src/app/virtual-challenge').default;
  const render=()=>{const html=renderToStaticMarkup(React.createElement(app));assert.match(html,/Virtual challenge • No real funding/);return html;};
  const preview=render();
  assert.match(preview,/Edit example rules/);assert.match(preview,/\$10,800.00/);assert.match(preview,/00:00 UTC/);
  const rules=load('src/lib/virtualChallenge');
  const at=Date.UTC(2026,1,1);
  const data=rules.challengeQuote(load('src/lib/demoMarket').demoMarket.getSnapshot(),at);
  data.prices['EUR/USD']=1;
  current=rules.startChallenge(rules.exampleRules,data);
  assert.match(render(),/Review virtual order/);
  assert.match(render(),/Leverage locked at 1:1/);
  assert.match(render(),/Lot size/);
  current=rules.tradeChallenge(current,data,{account:current.id,sequence:0,kind:'open',symbol:'EUR/USD',direction:'buy',quantity:5000});
  assert.match(render(),/Review close/);
  current=rules.markChallenge(current,{...data,prices:{}});
  assert.match(render(),/Price unavailable/);
  assert.match(render(),/Open P&amp;L —/);
  current=rules.markChallenge(current,{...data,at:at+1234,sourceTime:data.sourceTime+1000,prices:{...data.prices,'EUR/USD':0.8}});
  const recap=render();
  for(const phrase of ['Why did I fail?', '2026-02-01 00:00:01.234 UTC', 'Daily floor reached · $9500', 'Overall floor reached · $9000','Archive and try again']) assert.ok(recap.includes(phrase),phrase);
  assert.doesNotMatch(recap,/Review virtual order/);
});
