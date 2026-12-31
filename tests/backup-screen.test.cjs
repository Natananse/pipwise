const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

function backupScreen({ demo = false } = {}) {
  const slots = [], retries = [], starts = [], deleted = [];
  let index;
  const react = {
    createElement(type, props, ...children) { return { type, ...props, children }; },
    useState(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useRef: value => react.useState({ current: value })[0],
  };
  react.default = react;
  const record = name => ({
    ready: true, error: '', saving: false,
    async retry() { retries.push(name); },
  });
  const course = record('course'), practice = record('practice');
  const market = { ready: true, retrySave: async () => retries.push('market') };
  const work = { loaded: true, language: 'en', storageScope: demo ? 'demo' : 'user-0041',
    retrySave: async () => retries.push('work'),
    completed: ['forex'], wallet: { positions: [], history: [{ id: 'local' }] } };
  const remote = { revision: 'rev1', updatedAt: '2026-12-01T00:00:00Z',
    data: { completed: [], wallet: { positions: [], history: [] } } };
  const actions = {
    notice: '', clear() { actions.notice = ''; }, start: request => starts.push(request),
    async deleteCopy(copy) { deleted.push(copy); },
  };
  const screen = local({
    react, 'expo-router': {}, 'react-native': { Platform: { OS: 'android' } },
    '../components/design': { AppButton: 'button', Label: 'label' },
    '../components/reference': { referenceColors: {} },
    '../lib/session': { useSession: () => ({ demo, session: demo ? null : { user: { id: 'A' } } }) },
    '../lib/workspace': { useWorkspace: () => work },
    '../lib/lessonProgress': { useLessonProgress: () => course },
    '../lib/learnerRecords': { useLearnerRecord: () => practice },
    '../lib/lessonAttempts': { coursePath: ids => ({ count: ids.length }) },
    '../lib/demoMarketProvider': { useDemoMarketStatus: () => market },
    '../lib/backupBoundary': { useBackupActions: () => actions },
    '../lib/backupTransport': { cloudEnabled: true, inspectBackup: async () => remote },
    '../lib/demoMarket': {}, '../lib/demoBackup': {}, '../lib/practiceLog': {}, '../lib/progressSync': {},
  })('src/app/backup').default;
  function nodes(node) {
    if (!node || typeof node !== 'object' || node.visible === false) return [];
    return [node, ...node.children.flatMap(nodes)];
  }
  function render() { index = 0; return nodes(screen()); }
  const button = label => render().find(n => n.type === 'button' && n.label === label);
  async function press(label) {
    const control = button(label);
    assert.ok(control && !control.disabled && !control.busy, label);
    await control.onPress();
  }
  const text = () => render().filter(n => n.type === 'label').flatMap(n => n.children).join(' ');
  return { course, practice, work, market, actions, remote, retries, starts, deleted, button, press, text };
}

test('Android demo blocks backup and retries only the failed local record', async () => {
  for (const name of ['course', 'practice', 'work', 'market']) {
    const app = backupScreen({ demo: true });
    const error = name === 'work' || name === 'market' ? 'storageError' : 'error';
    app[name][error] = 'Local progress unavailable';
    if (name === 'course') app.course.ready = false;
    assert.equal(app.button('Create backup').disabled, true);
    await app.press('Retry local progress');
    assert.deepEqual(app.retries, [name]);
    app[name][error] = '';
    app.course.ready = true;
    assert.ok(!app.button('Create backup').disabled);
  }
});

test('a local error permits cloud review and confirmed deletion without replacing local progress', async () => {
  const app = backupScreen();
  app.course.error = 'Unsaved answer';
  const before = JSON.stringify(app.work);
  await app.press('Check cloud copy');
  assert.equal(app.button('Sync now').disabled, true);
  await app.press('Remove cloud backup');
  assert.deepEqual(app.deleted, []);
  const confirm = app.button('Delete cloud copy');
  assert.ok(!confirm.disabled && !confirm.busy);
  const first = confirm.onPress();
  assert.equal(app.button('Delete cloud copy').busy, true);
  await Promise.all([first, confirm.onPress()]);
  assert.deepEqual(app.deleted, [app.remote]);
  assert.deepEqual(app.starts, []);
  assert.equal(JSON.stringify(app.work), before);
  assert.equal(app.course.error, 'Unsaved answer');
});

test('a save failure after the preview opens disables sync immediately', async () => {
  const app = backupScreen();
  await app.press('Check cloud copy');
  assert.ok(!app.button('Sync now').disabled);
  app.practice.error = 'Unsaved puzzle';
  assert.equal(app.button('Sync now').disabled, true);
});

test('backup notices explain conflicting reflections and invalid progress', () => {
  const app = backupScreen();
  app.actions.notice = 'REFLECTION_CONFLICT';
  assert.match(app.text(), /different answers.*reflection.*unchanged/i);
  app.actions.notice = 'INVALID_PROGRESS';
  assert.match(app.text(), /verify the saved progress.*keep the original copy/i);
  assert.doesNotMatch(app.text(), /backup unavailable/i);
});
