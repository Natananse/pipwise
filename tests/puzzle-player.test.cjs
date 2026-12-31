const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

function mount(restored, reducedMotion = false) {
  const [Label, AppButton, Pressable] = ['Label','AppButton','Pressable'];
  const effects = [];
  let stored = restored, sharing = false, refIndex = 0;
  const refs = [];
  const react = {
    createElement(type,props,...children) {
      return typeof type === 'function' ? type({...props,children}) : {type,...props,children};
    },
    useEffect(fn) { effects.push(fn); },
    useRef(initial) { return refs[refIndex++] ??= {current:initial}; },
    useState: () => [sharing,value=>{sharing=value;}],
  };
  const motion = { delay:()=>motion, duration:()=>motion, reduceMotion:()=>motion };
  const load = local({
    react: {__esModule:true,default:react,...react},
    'react-native':{Pressable,View:'View',useWindowDimensions:()=>({width:360,height:640})},
    'react-native-svg':{Line:'Line',Rect:'Rect',default:'Svg'},
    'react-native-reanimated':{__esModule:true,default:{View:'AnimatedView'},FadeInDown:motion,ReduceMotion:{System:'system'},useReducedMotion:()=>reducedMotion},
    'expo-router':{router:{}},'./PuzzleShare':{ PuzzleShare:'SharePreview' },'./PracticeScreen':{ PracticeAction:AppButton },'./PracticeChooser':{ PracticeChooser:'Chooser' },
    '../lib/haptics':{lightHaptic(){}},
    '../lib/learnerRecords': { useLearnerRecord(_key,initial,valid) {
      stored ??= initial;
      return {value:stored,ready:true,update(fn) { stored=fn(stored); assert.ok(valid(stored)); }};
    }},
    './design': {Label, AppButton, Row:'Row', LoadingState:'Loading'},
    './reference':{ReferenceScreen:'Screen',useReferenceColors:()=>({})},
  },{requestAnimationFrame:fn=>fn()});
  const {PuzzlePlayer} = load('src/components/PuzzlePlayer');
  function render() {
    refIndex = 0;
    const tree = PuzzlePlayer({});
    for (const effect of effects.splice(0)) effect();
    return tree;
  }
  render();
  const flatten = item => Array.isArray(item) ? item.flatMap(flatten) : item && typeof item === 'object' ? [item,...flatten(item.children)] : [item];
  const find = type => flatten(render()).filter(v => v?.type===type);
  return {text:()=>flatten(render()).filter(v=>typeof v==='string').join(' '),
    choose:index=>find(Pressable)[index].onPress,
    button:label=>find(AppButton).find(b=>b.label===label)?.onPress,
    saved:()=>JSON.parse(JSON.stringify(stored)),find};
}

test('reduced motion shows all three fee rows without entering animations on Android restore',()=>{
  const screen=mount();
  screen.choose(0)();
  assert.equal(screen.find('AnimatedView').length,4);
  const restored=mount(screen.saved(),true);
  assert.equal(restored.find('AnimatedView').length,0);
  for (const amount of ['+$0.20','−$0.43404','−$0.23']) assert.ok(restored.text().includes(amount));
});

test('answer feedback scrolls into view once, without moving the screen on rotation or restore',()=>{
  const screen=mount();
  const scrolls=[];
  const scroller={scrollTo:({y,animated})=>scrolls.push([y,animated])};
  const placeFeedback = (player,y) => {
    player.find('Screen')[0].scrollRef.current=scroller;
    player.find('View').find(v=>v.onLayout).onLayout({nativeEvent:{layout:{y}}});
  };
  screen.choose(0)();
  placeFeedback(screen,570);
  placeFeedback(screen,390);
  placeFeedback(mount(screen.saved()),540);
  assert.deepEqual(scrolls,[[562,false]]);
});

test('the actual player locks first answers, shows selected feedback, restores precise math, then asks the five-pip follow-up',()=>{
  const screen=mount();
  assert.match(screen.text(),/Price went up. Did I profit/);
  assert.doesNotMatch(screen.text(),/0.43404|Net result|43¢/);
  assert.equal(screen.button('Show the math'),undefined);
  const tapA=screen.choose(0),tapC=screen.choose(2);
  tapA(); tapC();
  assert.equal(screen.saved().attempts.PW21.choice,'gross');
  assert.match(screen.text(),/price move alone/);
  assert.match(screen.text(),/−\$0.43404/);
  screen.button('Show the math')();
  const restart = mount(screen.saved());
  for(const amount of ['0.21700','0.21704','−$0.23404']) assert.ok(restart.text().includes(amount));
  restart.button('Try another')();
  assert.match(restart.text(),/1.08550/);
  assert.doesNotMatch(restart.text(),/0.43410|0.06590/);
  restart.choose(1)();
  restart.button('Show the math')();
  assert.match(restart.text(),/0.43410/);
  assert.match(restart.text(),/0.06590/);
  assert.equal(restart.find('SharePreview').length,0);
  restart.button('Challenge a friend')();
  assert.equal(restart.find('SharePreview')[0].code,'PW51');
});
