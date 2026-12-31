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
    useId: () => 'exercise-test',
    useEffect(fn) { effects.push(fn); },
    useRef(initial) { return refs[refIndex++] ??= {current:initial}; },
    useState: () => [sharing,value=>{sharing=value;}],
  };
  const motion = { delay:()=>motion, duration:()=>motion, reduceMotion:()=>motion };
  const load = local({
    react: {__esModule:true,default:react,...react},
    'react-native':{Pressable,View:'View',useWindowDimensions:()=>({width:360,height:640})},
    'react-native-svg':{Line:'Line',Rect:'Rect',Path:'Path',Stop:'Stop',Defs:'Defs',LinearGradient:'LinearGradient',default:'Svg'},
    'react-native-reanimated':{__esModule:true,default:{View:'AnimatedView'},FadeInDown:motion,ReduceMotion:{System:'system'},useReducedMotion:()=>reducedMotion},
    'expo-router':{router:{}},'./PuzzleShare':{ PuzzleShare:'SharePreview' },'./PracticeScreen':{ PracticeAction:AppButton },'./PracticeChooser':{ PracticeChooser:'Chooser' },
    '../lib/haptics':{lightHaptic(){}},
    '../lib/learnerRecords': { useLearnerRecord(_key,initial,valid) {
      stored ??= initial;
      return {value:stored,ready:true,update(fn) { stored=fn(stored); assert.ok(valid(stored)); }};
    }},
    './design': {Label, AppButton, Row:'Row', LoadingState:'Loading'},
    './reference':{ReferenceScreen:'Screen',referenceColors:{},useReferenceColors:()=>({})},
  },{requestAnimationFrame:fn=>fn()});
  const {PuzzlePlayer, PuzzlePlot} = load('src/components/PuzzlePlayer');
  function render() {
    refIndex = 0;
    const tree = PuzzlePlayer({});
    for (const effect of effects.splice(0)) effect();
    return tree;
  }
  render();
  const flatten = item => Array.isArray(item) ? item.flatMap(flatten) : item && typeof item === 'object' ? [item,...flatten(item.children)] : [item];
  const find = type => flatten(render()).filter(v => v?.type===type);
  return {plot:chart=>flatten(PuzzlePlot({chart})),text:()=>flatten(render()).filter(v=>typeof v==='string').join(' '),
    choose:index=>find(Pressable)[index].onPress,
    button:label=>find(AppButton).find(b=>b.label===label)?.onPress,
    saved:()=>JSON.parse(JSON.stringify(stored)),find};
}

test('the Analyze entry puzzles aggregate only observed tick moves into bounded native-size bodies', () => {
  const screen = mount();
  const { puzzleByCode, puzzleCandles, puzzles } = local()('src/lib/puzzles');
  assert.equal(screen.find('Rect').length, 4);
  for (const id of ['PW21', 'PW51', 'OH11', 'WK11']) {
    const { chart } = puzzleByCode(id), nodes = screen.plot(chart);
    const bars = puzzleCandles(chart), bodies = nodes.filter(n => n?.type === 'Rect');
    const wicks = nodes.filter(n => n?.type === 'Line' && n.x1 === n.x2);
    const low = Math.min(...chart.values), high = Math.max(...chart.values);
    const y = price => 108 * (0.84 - 0.68 * (price - low) / (high - low));
    assert.equal(bars.length, id.startsWith('PW') ? 4 : 1);
    assert.equal(bodies.length, bars.length);
    assert.equal(wicks.length, bars.length);
    assert.equal(bars[0].open, chart.values[0]);
    assert.equal(bars.at(-1).close, chart.values.at(-1));
    bars.forEach(({open,high,low,close}, i) => {
      const ticks = chart.values.slice(i * chart.movesPerCandle, (i + 1) * chart.movesPerCandle + 1);
      assert.deepEqual([open,high,low,close], [ticks[0],Math.max(...ticks),Math.min(...ticks),ticks.at(-1)]);
      const body = bodies[i], wick = wicks[i];
      assert.equal(body.width, 9.6);
      assert.equal(wick.strokeWidth, 1);
      assert.equal(wick.x1, body.x + body.width / 2);
      assert.equal(wick.y1, y(high));
      assert.equal(wick.y2, y(low));
      assert.ok(Math.abs(body.height - Math.abs(y(open)-y(close))) < 1e-8);
      assert.ok(Math.abs(body.y - Math.min(y(open),y(close))) < 1e-8);
    });
  }
  for (const {chart} of puzzles.filter(p => !p.chart.movesPerCandle)) {
    assert.equal(screen.plot(chart).some(n => n?.type === 'Rect'), false);
  }
});

test('narrow Analyze screens shorten visible actions without losing accessible labels, touch size or destinations', () => {
  const routes = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, ...props, children }),
    useState: initial => [initial, () => {}],
  };
  let dimensions = { width: 390, fontScale: 1 };
  const load = local({
    react: { __esModule: true, default: react, ...react },
    'react-native': { Pressable: 'Pressable', View: 'View', useWindowDimensions: () => dimensions },
    'expo-router': { router: { push: route => routes.push(route) } },
    '../lib/usePracticeDay': { usePracticeDay: () => new Date('2027-01-01T00:00:00Z') },
    './reference': { useReferenceColors: () => ({}) },
    './design': { Label: 'Label', Row: 'Row', AppButton: 'AppButton', Sheet: 'Sheet' },
  });
  const { PracticeChooser } = load('src/components/PracticeChooser');
  const { emptyPractice } = load('src/lib/practiceLog');
  const render = () => PracticeChooser({ log: emptyPractice, onCharts: () => routes.push('charts') }).children[0].children.flat();
  const labels = ['Daily challenge', 'Charts', 'Replay', 'More & codes'];
  assert.deepEqual(render().map(button => button.children[0].children[0]), labels);
  for (dimensions of [{ width: 320, fontScale: 1 }, { width: 390, fontScale: 1.25 }]) {
    const buttons = render();
    assert.deepEqual(buttons.map(button => button.children[0].children[0]), ['Daily', 'Charts', 'Replay', 'More']);
    assert.deepEqual(buttons.map(button => button.accessibilityLabel), labels);
    for (const button of buttons) {
      const style = button.style({ pressed: false });
      assert.ok(style.minHeight >= 48 && style.minWidth >= 48);
    }
    buttons[1].onPress();
    buttons[2].onPress();
    assert.deepEqual(routes.splice(0), ['charts', '/replay']);
  }
});

test('close-only puzzles draw the exact observation path and retain the dashed hypothetical recovery', () => {
  const screen = mount();
  const chart = { values:[100, 90, 95, 110], start:'100', end:'110', hypotheticalAfter:1 };
  const recovery = screen.plot(chart).filter(node => node?.type === 'Line' && node.stroke !== '#465249');
  assert.deepEqual(recovery.map(line => line.strokeDasharray), [undefined, '6 5', '6 5']);
  assert.deepEqual(recovery.map(line => line.y2), [92, 72.5, 14]);
});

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
