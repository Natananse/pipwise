const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(path, imports = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, require: name => imports[name] });
  return module.exports;
}

const bank = load('src/lib/lessons.ts');
const practice = load('src/lib/chartPractice.ts', { './market': load('src/lib/market.ts') });

function renderScreen(name, state) {
  const slots = [];
  let cursor;
  const react = {
    createElement(type, props, ...children) {
      return typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children };
    },
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useMemo: callback => callback(),
  };
  react.default = react;
  const workspace = {
    loaded: true, completed: [], bookmarks: [], ...state,
    update: patch => Object.assign(workspace, patch),
    answerPrediction: (id, value) => { workspace.predictionAnswers[id] ??= value; },
  };
  const Screen = load(`src/app/(tabs)/${name}.tsx`, {
    react, 'expo-router': {}, 'react-native-svg': {},
    'react-native': { Pressable: 'Pressable', View: 'View', useWindowDimensions: () => ({ width: 340, height: 600 }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({}) },
    '../../components/design': { AppButton: 'AppButton', Label: 'Label', Sheet: 'Sheet' },
    '../../components/PredictionChart': { PredictionChart: 'PredictionChart' },
    '../../components/reference': { referenceColors: {} },
    '../../lib/chartPractice': practice,
    '../../lib/lessons': { ...bank, startQuiz: lesson => bank.startQuiz(lesson, () => 0) },
    '../../lib/responsiveLayout': { responsiveLayout: () => ({}) },
    '../../lib/theme': { fonts: {} },
    '../../lib/workspace': { useWorkspace: () => workspace },
  }).default;
  function nodes(node) {
    if (Array.isArray(node)) return node.flatMap(nodes);
    if (!node || typeof node !== 'object' || node.visible === false) return [];
    return [node, ...nodes(node.children), ...nodes(node.footer)];
  }
  return { workspace, render() { cursor = 0; return nodes(Screen()); } };
}

test('shuffled answers are graded by identity and duplicate completion cannot unlearn a lesson', () => {
  const { workspace, render } = renderScreen('learn');
  const [first, second] = bank.lessons;
  const radios = () => render().filter(node => node.accessibilityRole === 'radio');
  const action = () => render().find(node => node.label === 'Complete & continue');
  const sheet = () => render().find(node => node.type === 'Sheet');
  render().find(node => node.label === 'Continue lesson 1').onPress();
  assert.equal(sheet().scrollKey, first.id);
  assert.equal(action().disabled, true);
  const text = option => option.children[0].children[0];
  const options = radios().map(text);
  assert.notDeepEqual(options, Array.from(first.answers));
  radios().find(node => text(node) !== first.answers[first.correct]).onPress();
  assert.deepEqual(radios().map(text), options);
  assert.equal(action().disabled, true);
  action().onPress();
  assert.equal(workspace.completed.length, 0);
  radios().find(node => text(node) === first.answers[first.correct]).onPress();
  assert.equal(action().disabled, false);
  const complete = action().onPress;
  complete();
  complete();
  assert.deepEqual(Array.from(workspace.completed), [first.id]);
  assert.equal(sheet().scrollKey, second.id);
  assert.equal(action().disabled, true);
  assert.ok(radios().every(option => !option.accessibilityState.checked));
});

test('jumping to the final chart cannot reset an unfinished exercise and a replay clears only current scores', () => {
  const { workspace, render } = renderScreen('analyse', { predictionAnswers: { 'chart-practice-v1-0': 'down' } });
  const progress = () => render().find(node => node.accessibilityRole === 'progressbar').accessibilityValue.now;
  const chart = () => render().find(node => node.type === 'PredictionChart');
  const action = () => render().find(node => node.type === 'AppButton');
  assert.equal(progress(), 0);
  render().find(node => node.accessibilityLabel === 'Chart 10, unanswered').onPress();
  assert.equal(chart().candles.length, 48);
  render().find(node => node.accessibilityLabel === '↓ Down').onPress();
  assert.equal(chart().candles.length, 53);
  assert.equal(progress(), 1);
  assert.equal(action().label, 'Next chart');
  action().onPress();
  assert.equal(chart().revealed, false);
  assert.equal(progress(), 1);
  for (let i = 0; i < practice.practiceRoundCount - 1; i++) {
    const round = practice.chartPracticeRound(i);
    workspace.answerPrediction(round.id, round.result);
  }
  assert.equal(progress(), 10);
  assert.equal(action().label, 'Practice again');
  action().onPress();
  assert.equal(progress(), 0);
  assert.deepEqual(Object.keys(workspace.predictionAnswers), ['chart-practice-v1-0']);
});
