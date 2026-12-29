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
  vm.runInNewContext(outputText, { module, exports: module.exports, AbortController, require: name => imports[name] });
  return module.exports;
}

const bank = load('src/lib/lessons.ts');
const practice = load('src/lib/chartPractice.ts', { './market': load('src/lib/market.ts') });
const course = load('src/lib/lessonExercises.ts');
const foundations = load('src/lib/readingsFoundations.ts');
const practiceReadings = load('src/lib/readingsPractice.ts');
const amReadings = { ...foundations.readingsFoundations, ...practiceReadings.readingsPractice };
const attempts = load('src/lib/lessonAttempts.ts', { './lessonExercises': course, './lessons': bank });

function renderScreen(name, state, params = {}, ads = { supportsSeasonAds: false }) {
  const slots = [];
  const routes = [];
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
    useRef: initial => react.useState({ current: initial })[0],
    useEffect: callback => callback(),
    useEffectEvent: callback => callback,
  };
  react.default = react;
  const workspace = {
    loaded: true, completed: [], bookmarks: [], language: 'en', ...state,
    update: patch => Object.assign(workspace, patch),
    answerPrediction: (id, value) => { workspace.predictionAnswers[id] ??= value; },
  };
  const native = { Pressable: 'Pressable', TextInput: 'TextInput', View: 'View', useWindowDimensions: () => ({ width: 340, height: 600 }) };
  const design = { AppButton: 'AppButton', Label: 'Label', Sheet: 'Sheet', Icon: 'Icon', Row: 'Row' };
  const store = { ready: true, error: '', value: attempts.initialProgress, update: fn => { store.value = fn(store.value); } };
  const progress = { useLessonProgress: () => store };
  const engine = { ...attempts, openAttempt: (data, mode, id) => attempts.openAttempt(data, mode, id, () => 0) };
  const lessonChart = load('src/components/LessonChart.tsx', {
    react, 'react-native': native, 'react-native-svg': {}, './design': design, '../lib/theme': { fonts: {} }, '../lib/lessonExercises': course,
  });
  const reading = load('src/components/LessonReading.tsx', {
    react, 'react-native': native, './design': design,
    '../lib/readingsFoundations': foundations, '../lib/readingsPractice': practiceReadings,
  });
  const activity = load('src/components/LessonActivity.tsx', {
    './LessonReading': reading,
    react, 'react-native': native, './design': design, '../lib/theme': { fonts: {} }, './LessonChart': lessonChart,
    '../lib/lessonExercises': course, '../lib/lessonAttempts': engine, '../lib/lessonProgress': progress,
  });
  const unlock = load('src/components/LessonSeasonUnlock.tsx', {
    react, 'react-native': native, './design': design, './LessonActivity': activity, '../ads/seasonAd': ads,
    '../lib/lessonAttempts': engine, '../lib/lessonProgress': progress, '../lib/workspace': { useWorkspace: () => workspace },
  });
  const imports = {
    '../../ads/seasonAd': ads, '../../components/LessonSeasonUnlock': unlock,
    '../../components/CourseCertificate': { CourseCertificate: 'CourseCertificate' },
    react, 'expo-router': { useLocalSearchParams: () => params, useIsFocused: () => true, router: { setParams: patch => Object.assign(params, patch), push: route => routes.push(route), canGoBack: () => false, replace: route => routes.push(route) } }, 'react-native-svg': {},
    'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({}) },
    '../../components/design': design, '../../components/LessonActivity': activity, '../../components/LessonGlossary': {},
    '../../components/PuzzlePlayer': { PuzzlePlayer: 'PuzzlePlayer' },
    '../../components/PredictionChart': { PredictionChart: 'PredictionChart' },
    '../../components/reference': { referenceColors: {} },
    '../../lib/chartPractice': practice,
    '../../lib/lessons': bank, '../../lib/lessonExercises': course, '../../lib/lessonAttempts': engine, '../../lib/lessonProgress': progress,
    '../../lib/responsiveLayout': { responsiveLayout: () => ({}) },
    '../../lib/theme': { fonts: {} },
    '../../lib/workspace': { useWorkspace: () => workspace },
  };
  for (const name of Object.keys(imports)) if (name.startsWith('../../')) imports[name.slice(3)] = imports[name];
  const Screen = load(name === 'mini-lesson' ? 'src/app/mini-lesson.tsx' : `src/app/(tabs)/${name}.tsx`, imports).default;
  function nodes(node) {
    if (Array.isArray(node)) return node.flatMap(nodes);
    if (!node || typeof node !== 'object' || node.visible === false) return [];
    return [node, ...nodes(node.children), ...nodes(node.footer)];
  }
  return { workspace, routes, store, render() { cursor = 0; return nodes(Screen()); } };
}

test('Learn offers the free fee challenge before the first chapter without changing progress', () => {
  const { workspace, routes, render } = renderScreen('learn');
  const nodes = render();
  const links = nodes.filter(node => node.accessibilityLabel?.startsWith('Price went up. Did I profit?'));
  assert.equal(links.length, 1);
  assert.ok(nodes.indexOf(links[0]) < nodes.findIndex(node => node.accessibilityLabel === 'Choose chapter'));
  links[0].onPress();
  assert.deepEqual(routes, ['/puzzle?code=PW21']);
  assert.deepEqual(workspace.completed, []);
});

test('Progress resumes the next course lesson once after restoration, retaining the saved answer', () => {
  const [first, second] = bank.lessons;
  const params = { resumeLesson: '2' };
  const { render, store, workspace } = renderScreen('learn', { completed: [first.id] }, params);
  const opened = attempts.openAttempt(store.value, 'course', second.id);
  const saved = attempts.act(opened, 'course', second.id, 1, { type: 'select', choice: 'match' });
  store.value = saved;
  store.ready = false;
  render();
  assert.equal(params.resumeLesson, '2');
  store.ready = true;
  render();
  assert.equal(params.resumeLesson, undefined);
  assert.ok(render().some(node => node.accessibilityRole === 'radio' && node.accessibilityState.checked));
  render().find(node => node.scrollKey === second.id).onClose();
  assert.ok(!render().some(node => node.scrollKey === second.id));
  assert.deepEqual(workspace.completed, [first.id]);
  assert.equal(store.value, saved);
});

test('a stale, malformed or locked Progress link cannot reveal a lesson or start an unlock offer', () => {
  const completed = bank.lessons.slice(0, 10).map(item => item.id);
  const params = { resumeLesson: '11' };
  const { render, store } = renderScreen('learn', { completed }, params, { supportsSeasonAds: true });
  render();
  assert.equal(params.resumeLesson, undefined);
  assert.ok(!render().some(node => node.type === 'Sheet'));
  assert.equal(store.value, attempts.initialProgress);
  const unlocked = { ...store.value, seasonRewards: { 2: 2 } };
  store.value = unlocked;
  render();
  assert.ok(!render().some(node => node.type === 'Sheet'));
  for (const request of ['10', '12', '011', ['11']]) {
    params.resumeLesson = request;
    render();
    assert.equal(params.resumeLesson, undefined);
    assert.ok(!render().some(node => node.type === 'Sheet'));
    assert.equal(store.value, unlocked);
  }
  params.resumeLesson = '11';
  render();
  assert.ok(render().some(node => node.scrollKey === bank.lessons[10].id));
});

test('the nine-season path shows the restored credit and never opens or rewards a locked future lesson', () => {
  const completed = bank.lessons.slice(0, 10).map(item => item.id);
  const { render, store, routes } = renderScreen('learn', { completed }, {}, {
    supportsSeasonAds: true, showSeasonAd: () => assert.fail('browsing is not an ad opt-in'),
  });
  const button = label => render().find(node => node.accessibilityLabel === label);
  const seasonRows = () => render().filter(node => /^Season \d · Lessons/.test(node.accessibilityLabel));
  store.ready = false;
  button('Choose season').onPress();
  assert.equal(button('Unlock season 2'), undefined);
  assert.match(seasonRows()[1].accessibilityLabel, /Loading/);
  store.value = { ...store.value, seasonRewards: { 2: 1 } };
  store.ready = true;
  const rows = seasonRows();
  assert.equal(rows.length, 9);
  for (const [index, row] of rows.entries()) {
    const first = 10 * index + 1;
    const last = Math.min(83, first + 9);
    assert.equal(row.accessibilityLabel.split(' · ')[1], 'Lessons ' + first + '–' + last);
    assert.equal(row.accessibilityState.selected, index === 1);
  }
  assert.match(rows[0].accessibilityLabel, /10\/10 · Completed/);
  assert.match(rows[1].accessibilityLabel, /0\/10 · 1 of 2 video ads completed/);
  assert.match(rows[8].accessibilityLabel, /0\/3 · Locked/);
  rows[8].onPress();
  const lastSeason = render().filter(node => /^Lesson \d+ · /.test(node.accessibilityLabel));
  assert.equal(lastSeason.length, 3);
  assert.ok(lastSeason.every(node => node.disabled));
  lastSeason[0].onPress();
  button('Lesson library').onPress();
  button('Search lessons').onChangeText('83');
  assert.equal(button('Practice without credit · ' + bank.lessons[82].title), undefined);
  render().find(node => node.title === 'Lesson library').onClose();
  button('Unlock season 2').onPress();
  assert.ok(button('Watch ad 2 of 2'));
  assert.deepEqual(routes, []);
  assert.equal(store.value.seasonRewards[2], 1);
  assert.equal(Object.keys(store.value.course).length, 0);
});

test('library searches beyond visible rows and separates saved lessons from real first mistakes without editing either', () => {
  const [first, second] = bank.lessons;
  const last = bank.lessons.at(-1);
  const { render, store, workspace, routes } = renderScreen('learn', { bookmarks: [last.id], completed: [first.id, second.id] });
  const progress = { ...store.value, first: { [first.id]: false, [second.id]: true } };
  store.value = progress;
  const button = label => render().find(node => node.accessibilityLabel === label);
  const practiceRows = () => render().filter(node => node.accessibilityLabel?.startsWith('Practice without credit · '));
  button('Lesson library').onPress();
  assert.equal(practiceRows().length, 20);
  for (const limit of [20, 40, 60, 80]) button('Show more lessons · ' + limit + '/83').onPress();
  assert.equal(practiceRows().length, 83);
  button('Saved').onPress();
  assert.deepEqual(practiceRows().map(row => row.accessibilityLabel), ['Practice without credit · ' + last.title]);
  button('All').onPress();
  assert.equal(practiceRows().length, 20);
  button('Search lessons').onChangeText(course.exercises[last.id].titleAm);
  assert.ok(button('Practice without credit · ' + last.title));
  button('Missed').onPress();
  assert.equal(practiceRows().length, 0);
  button('Search lessons').onChangeText('');
  assert.deepEqual(practiceRows().map(row => row.accessibilityLabel), ['Practice without credit · ' + first.title]);
  practiceRows()[0].onPress();
  assert.equal(routes[0].params.number, '1');
  assert.equal(store.value, progress);
  assert.deepEqual(workspace.bookmarks, [last.id]);
  assert.deepEqual(workspace.completed, [first.id, second.id]);
  button('Lesson library').onPress();
  assert.ok(button('All').accessibilityState.selected);
  assert.equal(button('Search lessons').value, '');
});

test('Amharic season and chapter browsing keeps the correct next lesson and opens migrated reviews without ads', () => {
  const completed = [...bank.lessons.slice(0, 10).map(item => item.id), bank.lessons[81].id];
  const { render, store, workspace } = renderScreen('learn', { language: 'am', completed }, {}, {
    supportsSeasonAds: true, showSeasonAd: () => assert.fail('legacy review is always free'),
  });
  const button = label => render().find(node => node.accessibilityLabel === label);
  button('ዙር ይምረጡ').onPress();
  button('ዙር 9 · ትምህርት 81–83 · 1/3 · የተከፈተ').onPress();
  const legacy = render().find(node => node.accessibilityLabel?.startsWith('ትምህርት 82 · '));
  assert.equal(legacy.disabled, false);
  legacy.onPress();
  render().find(node => node.scrollKey === bank.lessons[81].id).onClose();
  button('ምዕራፍ ይምረጡ').onPress();
  const chapters = render().filter(node => node.accessibilityState?.selected === false && !node.accessibilityLabel);
  assert.equal(chapters.length, bank.lessonChapters.length);
  chapters[0].onPress();
  assert.ok(button('ዙር 2 ይክፈቱ'));
  assert.deepEqual(Object.keys(store.value.course), [bank.lessons[81].id]);
  assert.equal(workspace.completed, completed);
});

test('Android Back invalidates a queued lesson completion without losing the checked answer', () => {
  const { render, store, workspace } = renderScreen('learn');
  const [first, second] = bank.lessons;
  const button = label => render().find(node => node.accessibilityLabel === label);
  button('Start lesson 1').onPress();
  button(course.exercises[first.id].choices[0].label.en).onPress();
  button('Check answer').onPress();
  const staleFinish = button('Complete & continue').onPress;
  render().find(node => node.scrollKey === first.id).onClose();
  staleFinish();
  assert.deepEqual(workspace.completed, []);
  assert.equal(store.value.course[first.id].checked, true);
  assert.equal(store.value.course[second.id], undefined);
  button('Continue lesson 1').onPress();
  button('Complete & continue').onPress();
  assert.deepEqual(Array.from(workspace.completed), [first.id]);
});

test('guided practice is optional after checking the first lesson and preserves the answer without completing it', () => {
  const { workspace, render, store, routes } = renderScreen('learn');
  const action = label => render().find(node => node.accessibilityLabel === label);
  action('Start lesson 1').onPress();
  assert.equal(action('Try the guided trade'), undefined);
  const first = bank.lessons[0];
  action(course.exercises[first.id].choices[0].label.en).onPress();
  action('Check answer').onPress();
  const answer = store.value.course[first.id];
  action('Try the guided trade').onPress();
  assert.deepEqual(routes, ['/walkthrough']);
  assert.equal(workspace.completed.length, 0);
  action('Continue lesson 1').onPress();
  assert.equal(store.value.course[first.id], answer);
  assert.equal(action('Complete & continue').disabled, false);
});

test('Learn exposes the certificate only after completing the entire course with no outstanding storage failure', () => {
  const ids = bank.lessons.map(lesson => lesson.id);
  const { render, workspace, store } = renderScreen('learn', { language: 'am', completed: [...ids.slice(0, -1), ids[0], 'legacy'] });
  const certificate = () => render().find(node => node.type === 'CourseCertificate');
  assert.equal(certificate(), undefined);
  workspace.completed = ids;
  store.saving = true;
  assert.equal(certificate(), undefined);
  store.saving = false;
  workspace.storageError = 'save failed';
  assert.equal(certificate(), undefined);
  workspace.storageError = '';
  assert.equal(certificate().am, true);
  assert.equal(certificate().completed, ids);
});

test('shuffled answers are graded by identity and duplicate completion cannot unlearn a lesson', () => {
  const { workspace, render, store } = renderScreen('learn');
  const [first, second] = bank.lessons;
  const radios = () => render().filter(node => node.accessibilityRole === 'radio');
  const action = label => render().find(node => node.accessibilityLabel === label);
  const sheet = () => render().find(node => node.type === 'Sheet');
  action('Start lesson 1').onPress();
  assert.equal(sheet().scrollKey, first.id);
  assert.equal(action('Check answer').disabled, true);
  const text = option => option.accessibilityLabel;
  const choices = course.exercises[first.id].choices;
  const options = radios().map(text);
  assert.notDeepEqual(options, Array.from(choices, choice => choice.label.en));
  radios().find(node => text(node) === choices[1].label.en).onPress();
  assert.deepEqual(radios().map(text), options);
  action('Check answer').onPress();
  assert.ok(render().some(node => node.children.includes(choices[1].feedback.en)));
  assert.ok(radios().every(node => node.disabled));
  assert.equal(action('Complete & continue'), undefined);
  assert.equal(workspace.completed.length, 0);
  action('Try again').onPress();
  radios().find(node => text(node) === choices[0].label.en).onPress();
  action('Check answer').onPress();
  assert.equal(store.value.first[first.id], false);
  assert.equal(action('Complete & continue').disabled, false);
  const complete = action('Complete & continue').onPress;
  complete();
  complete();
  assert.deepEqual(Array.from(workspace.completed), [first.id]);
  assert.equal(sheet().scrollKey, second.id);
  assert.equal(action('Check answer').disabled, true);
  assert.ok(radios().every(option => !option.accessibilityState.checked));
});

test('switching from English to Amharic keeps the same choice, feedback, attempt and lesson ID', () => {
  const { workspace, render, store } = renderScreen('learn', { language: 'ar' });
  const action = label => render().find(node => node.accessibilityLabel === label);
  const id = bank.lessons[0].id;
  const correct = course.exercises[id].choices[0];
  action('Start lesson 1').onPress();
  action(correct.label.en).onPress();
  const saved = store.value.course[id];
  action('Switch lessons to Amharic').onPress();
  assert.equal(workspace.language, 'ar', 'course language must preserve RTL navigation preferences');
  assert.equal(action(correct.label.am).accessibilityState.checked, true);
  assert.equal(store.value.course[id], saved);
  assert.ok(!render().some(node => node.children.includes(correct.feedback.am)));
  action('መልስ ያረጋግጡ').onPress();
  assert.ok(render().some(node => node.children.includes(correct.feedback.am)));
  action('አጠናቀው ይቀጥሉ').onPress();
  assert.deepEqual(Array.from(workspace.completed), [id]);
  assert.equal(store.value.first[id], true);
});

test('even a deep link to a locked lesson allows only practice and never changes course credit', () => {
  const { render, store, workspace, routes } = renderScreen('mini-lesson', {}, { number: '67', mode: 'course' });
  const action = label => render().find(node => node.accessibilityLabel === label);
  action('−$0.23').onPress();
  action('Check answer').onPress();
  action('Done').onPress();
  assert.deepEqual(routes, ['/(tabs)/learn']);
  assert.equal(store.value.practice['order-fees'].checked, true);
  assert.equal(Object.keys(store.value.first).length, 0);
  assert.equal(Object.keys(store.value.course).length, 0);
  assert.deepEqual(workspace.completed, []);
});

test('manual target example requires its own close and confirmation, then accepts a negative decimal', () => {
  const { render, store, workspace } = renderScreen('mini-lesson', { wallet: { cash: 4321 } }, { number: '73' });
  const action = label => render().find(node => node.accessibilityLabel === label);
  assert.equal(action('Check answer'), undefined);
  action('Close example position').onPress();
  assert.equal(action('Check answer'), undefined);
  action('Confirm example close').onPress();
  render().find(node => node.type === 'TextInput').onChangeText('0,50');
  action('Change sign · Exit minus target ($)').onPress();
  action('Check answer').onPress();
  assert.ok(action('Done'));
  assert.deepEqual(Array.from(store.value.practice['manual-targets'].answers), ['-0,50']);
  assert.deepEqual(workspace.wallet, { cash: 4321 });
});

test('a reflection keeps future closes out of the rendered tree until a note is saved', () => {
  const { render, store } = renderScreen('mini-lesson', {}, { number: '81' });
  const action = label => render().find(node => node.accessibilityLabel === label);
  const visible = () => render().some(node => node.children.includes('5    97  ·  100  ·  96  ·  99'));
  assert.equal(visible(), false);
  assert.equal(action('Save and reveal').disabled, true);
  render().find(node => node.type === 'TextInput').onChangeText('Three of the next five closes will exceed 100.');
  action('Save and reveal').onPress();
  assert.ok(visible());
  assert.ok(action('I reviewed my answer · Done'));
  assert.equal(Object.keys(store.value.first).length, 0);
});

test('all 83 lessons work through Learn controls when switching language before each submission', () => {
  const { workspace, store, render } = renderScreen('learn');
  const press = label => {
    const node = render().find(item => item.accessibilityLabel === label || item.label === label);
    assert.ok(node, label);
    assert.ok(!node.disabled, label);
    node.onPress();
  };
  const selectedLanguage = () => render().some(item => item.accessibilityLabel === 'Switch lessons to Amharic') ? 'en' : 'am';
  press('Start lesson 1');
  for (const [index, lesson] of bank.lessons.entries()) {
    const { id } = lesson;
    const ex = course.exercises[id];
    const lang = selectedLanguage();
    const am = lang === 'am';
    assert.ok(render().some(item => item.scrollKey === id));
    assert.ok(render().some(item => item.children.includes(ex.prompt[lang])), id);
    if (id === 'manual-targets') {
      press(am ? 'የምሳሌውን ግብይት ይዝጉ' : 'Close example position');
      press(am ? 'የምሳሌውን መዘጋት ያረጋግጡ' : 'Confirm example close');
    }
    if (id === 'chart-types') {
      assert.ok(!render().some(item => item.accessibilityRole === 'radio'));
      press(am ? 'ሻማዎችን ያሳዩ' : 'Show candles');
    }
    if (ex.kind === 'number') {
      for (const { label, expected } of ex.fields) {
        render().find(node => node.type === 'TextInput' && node.accessibilityLabel === label[lang]).onChangeText(String(expected));
      }
    } else if (ex.kind === 'order') {
      for (const item of ex.choices) press(item.label[lang]);
    } else if (ex.kind === 'reflect') {
      render().find(node => node.type === 'TextInput').onChangeText('I will review after the next three bars.');
    } else press(ex.choices[0].label[lang]);
    const previous = stableRecord(store.value.course[id]);
    press(am ? 'የትምህርቱን ቋንቋ ወደ እንግሊዝኛ ይቀይሩ' : 'Switch lessons to Amharic');
    const switched = selectedLanguage();
    assert.notEqual(lang, switched);
    assert.deepEqual(stableRecord(store.value.course[id]), previous);
    assert.ok(render().some(item => item.children.includes(ex.prompt[switched])), id);
    assert.ok(!render().some(item => item.children.includes(ex.solution[switched])), id);
    assert.ok(!render().some(item => ['Read more', 'ተጨማሪ ያንብቡ'].includes(item.accessibilityLabel)), id);
    const submit = id === 'trade-journal' || id === 'backtesting' ? ['Save and reveal', 'ያስቀምጡና ይግለጡ']
      : ex.kind === 'reflect' ? ['Compare with example', 'ከምሳሌው ጋር ያነጻጽሩ'] : ['Check answer', 'መልስ ያረጋግጡ'];
    press(submit[am ? 0 : 1]);
    assert.ok(render().some(item => item.children.includes(ex.solution[switched])), id);
    press(am ? 'Read more' : 'ተጨማሪ ያንብቡ');
    for (const paragraph of am ? lesson.content : amReadings[id]) {
      assert.ok(render().some(item => item.children.includes(paragraph)), id);
    }
    press(am ? 'Hide reading' : 'ተጨማሪ ንባቡን ይዝጉ');
    const last = index + 1 === bank.lessons.length;
    const finish = last ? ['Finish course', 'ትምህርቱን ያጠናቅቁ'] : ['Complete & continue', 'አጠናቀው ይቀጥሉ'];
    const prefix = ex.kind === 'reflect' ? am ? 'I reviewed my answer · ' : 'መልሴን ገምግሜአለሁ · ' : '';
    press(prefix + finish[am ? 0 : 1]);
    assert.equal(workspace.completed[index], id);
    assert.equal(store.value.first[id], ex.kind === 'reflect' ? undefined : true);
  }
  assert.equal(workspace.completed.length, 83);
  assert.equal(workspace.language, 'en');
  function stableRecord(record) { return JSON.parse(JSON.stringify(record)); }
});

test('direct practice links open a chart while daily and puzzle-code links still open puzzles', () => {
  const params = { open: 'charts' };
  const { render, workspace } = renderScreen('analyse', { language: 'am', predictionAnswers: {} }, params);
  assert.equal(render().find(node => node.type === 'PredictionChart').revealed, false);
  render().find(node => node.accessibilityLabel === '↓ ዝቅ').onPress();
  assert.equal(workspace.predictionAnswers['chart-practice-v2-0'], 'down');
  assert.equal(render().find(node => node.type === 'PredictionChart').revealed, true);
  render().find(node => node.accessibilityLabel === 'ወደ ጥያቄዎች ይመለሱ').onPress();
  assert.equal(params.open, undefined);
  for (const open of [undefined, 'daily', 'PW21']) {
    params.open = open;
    assert.ok(render().some(node => node.type === 'PuzzlePlayer'));
  }
});

test('jumping to the final chart cannot reset an unfinished exercise and a replay clears only current scores', () => {
  const { workspace, render } = renderScreen('analyse', { predictionAnswers: { 'chart-practice-v1-0': 'down' } });
  render().find(node => node.type === 'PuzzlePlayer').onCharts();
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

test('Android completion stops before lesson 11, opt-ins are separate, retries preserve credit and replay stays free', async () => {
  const calls = [];
  const replies = ['closed', 'earned', 'unavailable', 'earned'];
  const ads = {
    supportsSeasonAds: true,
    async showSeasonAd(earn) {
      const result = replies.shift();
      calls.push(result);
      if (result === 'earned') { earn(); earn(); }
      return result;
    },
  };
  const { render, store, workspace } = renderScreen('learn', { completed: bank.lessons.slice(0, 9).map(l => l.id) }, {}, ads);
  const action = label => render().find(item => item.accessibilityLabel === label || item.label === label);
  const press = label => {
    const button = action(label);
    assert.ok(button, label);
    assert.ok(!button.disabled, label);
    return button.onPress();
  };
  const tenth = bank.lessons[9].id;
  const eleventh = bank.lessons[10].id;
  press('Continue lesson 10');
  for (const { label, expected } of course.exercises[tenth].fields) {
    render().find(node => node.type === 'TextInput' && node.accessibilityLabel === label.en).onChangeText(String(expected));
  }
  press('Check answer');
  press('Complete & continue');
  assert.equal(workspace.completed.length, 10);
  assert.equal(store.value.course[eleventh], undefined);
  assert.deepEqual(calls, []);
  press('Not now');
  press('Unlock season 2');
  assert.deepEqual(calls, []);
  await press('Watch ad 1 of 2');
  assert.equal(store.value.seasonRewards, undefined);
  await press('Watch ad 1 of 2');
  assert.equal(store.value.seasonRewards[2], 1);
  assert.deepEqual(calls, ['closed', 'earned']);
  press('Not now');
  press('Unlock season 2');
  await press('Watch ad 2 of 2');
  assert.equal(store.value.seasonRewards[2], 1);
  assert.equal(store.value.course[eleventh], undefined);
  await press('Watch ad 2 of 2');
  assert.equal(store.value.seasonRewards[2], 2);
  press('Start lesson 11');
  assert.ok(store.value.course[eleventh]);
  assert.equal(workspace.completed.length, 10);
  render().find(node => node.scrollKey === eleventh).onClose();
  press('Continue lesson 11');
  assert.equal(calls.length, 4);
  assert.ok(render().some(node => node.scrollKey === eleventh));
});

test('Android practice and deep links cannot create or reveal a locked season exercise', () => {
  const { render, store, routes } = renderScreen('mini-lesson', {}, { number: '67' }, { supportsSeasonAds: true });
  const lesson = bank.lessons[66];
  store.value = attempts.openAttempt(store.value, 'practice', lesson.id);
  const before = store.value;
  const nodes = render();
  assert.ok(!nodes.some(node => node.children.includes(course.exercises[lesson.id].prompt.en)));
  nodes.find(node => node.label === 'Go to Learn').onPress();
  assert.deepEqual(routes, ['/(tabs)/learn']);
  assert.equal(store.value, before);
  const fresh = renderScreen('mini-lesson', { language: 'am' }, { number: '11' }, { supportsSeasonAds: true });
  assert.ok(fresh.render().some(node => node.label === 'ወደ ትምህርቶች ይሂዱ'));
  assert.equal(Object.keys(fresh.store.value.practice).length, 0);
});

test('unlocking from the library keeps the selected non-credit practice target', async () => {
  const ads = { supportsSeasonAds: true, showSeasonAd: async earn => { earn(); return 'earned'; } };
  const { render, store, routes } = renderScreen('learn', { completed: bank.lessons.slice(0, 10).map(l => l.id) }, {}, ads);
  const press = label => render().find(n => n.label === label || n.accessibilityLabel === label).onPress();
  render().find(n => n.accessibilityRole === 'button' && n.children.some(child => child?.children?.includes('Lesson library'))).onPress();
  press('Practice without credit · ' + bank.lessons[14].title);
  await press('Watch ad 1 of 2');
  await press('Watch ad 2 of 2');
  press('Practice lesson 15');
  assert.equal(routes[0].pathname, '/mini-lesson');
  assert.equal(routes[0].params.number, '15');
  assert.equal(Object.keys(store.value.course).length, 0);
});

test('library waits for saved season access before offering practice or ads', () => {
  const ads = { supportsSeasonAds: true, showSeasonAd: () => assert.fail('already unlocked') };
  const { render, store, routes } = renderScreen('learn', { completed: bank.lessons.slice(0, 10).map(l => l.id) }, {}, ads);
  store.ready = false;
  render().find(n => n.accessibilityRole === 'button' && n.children.some(child => child?.children?.includes('Lesson library'))).onPress();
  const practice = () => render().find(n => n.accessibilityLabel === 'Practice without credit · ' + bank.lessons[14].title);
  assert.equal(practice().disabled, true);
  assert.equal(practice().accessibilityState.disabled, true);
  practice().onPress(); // A tap queued during restoration must also be harmless.
  assert.equal(routes.length, 0);
  store.value = attempts.openAttempt(store.value, 'course', bank.lessons[10].id, () => 0);
  store.ready = true;
  assert.ok(!render().some(n => n.label === 'Watch ad 1 of 2'));
  assert.equal(practice().disabled, false);
  practice().onPress();
  assert.equal(routes[0].pathname, '/mini-lesson');
  assert.equal(routes[0].params.number, '15');
});

test('a new opt-in is disabled while a prior reward is saving or failed, including after closing the offer', async () => {
  const ads = { supportsSeasonAds: true, showSeasonAd: () => assert.fail('no further requests yet') };
  const { render, store } = renderScreen('learn', { completed: bank.lessons.slice(0, 10).map(l => l.id) }, {}, ads);
  const action = label => render().find(n => n.accessibilityLabel === label || n.label === label);
  store.value = { ...store.value, seasonRewards: { 2: 1 } };
  store.saving = true;
  action('Unlock season 2').onPress();
  assert.ok(render().some(node => node.children.includes('Saving progress…')));
  assert.equal(action('Watch ad 2 of 2').disabled, true);
  await action('Watch ad 2 of 2').onPress();
  action('Not now').onPress();
  store.saving = false;
  store.error = 'Storage full';
  action('Unlock season 2').onPress();
  assert.equal(action('Watch ad 2 of 2').disabled, true);
  await action('Watch ad 2 of 2').onPress();
  store.error = '';
  assert.equal(action('Watch ad 2 of 2').disabled, false);
});

test('declining the season offer invalidates a queued watch tap before an SDK request can start', async () => {
  let calls = 0;
  const ads = { supportsSeasonAds: true, showSeasonAd: async () => { calls++; return 'closed'; } };
  const completed = bank.lessons.slice(0, 10).map(item => item.id);
  const { render } = renderScreen('learn', { completed }, {}, ads);
  const action = label => render().find(node => node.accessibilityLabel === label || node.label === label);
  action('Unlock season 2').onPress();
  const staleWatch = action('Watch ad 1 of 2').onPress;
  action('Not now').onPress();
  await staleWatch();
  assert.equal(calls, 0);
  action('Unlock season 2').onPress();
  await action('Watch ad 1 of 2').onPress();
  assert.equal(calls, 1);
});
