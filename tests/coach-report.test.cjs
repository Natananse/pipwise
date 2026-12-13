const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const accountId = '12345678-1234-1234-1234-123456789abc';

function mount(submit, surface = 'Chart photo', timers = {}) {
  const slots = [], calls = [];
  let cursor, cleanup;
  const react = {
    createElement: (type, props, ...children) => ({ type, ...props, children }),
    useEffect(effect) { cleanup ??= effect(); },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = value; }];
    },
  };
  const { CoachReport } = local({
    react: { ...react, default: react },
    'expo-constants': { __esModule: true, default: { expoConfig: { version: '1.0.0' } } },
    'react-native': { Platform: { OS: 'android' }, View: 'View' },
    '../lib/workspace': { useWorkspace: () => ({ language: 'am' }) },
    '../lib/feedbackClient': { submitFeedback: async (payload, signal) => {
      calls.push({ payload, signal });
      return submit ? submit(calls.length) : { error: null };
    } },
    './design': Object.fromEntries(['AppButton', 'AppInput', 'Chip', 'Sheet', 'Label', 'ErrorState'].map(t => [t, t])),
  }, { AbortController, ...timers })('src/components/CoachReport');
  const flatten = node => Array.isArray(node) ? node.flatMap(flatten)
    : node && typeof node === 'object' ? [node, ...flatten(node.children)] : [];
  const render = () => { cursor = 0; return flatten(CoachReport({ surface, accountId })); };
  const item = label => render().find(node => node.label === label);
  const tap = label => item(label).onPress();
  const flag = () => { tap('Report AI response'); tap('Unsafe or offensive'); tap('1'); };
  return { calls, render, item, tap, flag, unmount: () => cleanup() };
}

test('an AI report needs a deliberate submission and carries no automatic attachments', async () => {
  const app = mount();
  app.tap('Report AI response');
  assert.equal(app.item('Send private report').disabled, true);
  app.tap('Cancel');
  assert.equal(app.calls.length, 0);
  app.flag();
  app.item('Details (optional)').onChangeText('  Dangerous claim  ');
  assert.equal(app.calls.length, 0);
  const send = app.item('Send private report').onPress;
  await Promise.all([send(), send()]);
  assert.equal(app.calls.length, 1);
  const delivered = app.calls[0].payload;
  assert.deepEqual({...delivered}, {
    user_id: accountId, client_report_id: delivered.client_report_id, category: 'other', rating: 1,
    app_version: '1.0.0', platform: 'android', language: 'am',
    message: '[AI report · Chart photo] Unsafe or offensive\nDangerous claim',
  });
  assert.equal(app.item('Report AI response'), undefined);
});

test('an unconfirmed report retries under the same ID unless the user changes it', async () => {
  const app = mount(n => {
    if (n < 3) throw new Error('untrusted upstream detail');
    return { error: null };
  }, 'Trade explanation');
  app.flag();
  await app.tap('Send private report');
  assert.match(app.render().find(n => n.type === 'ErrorState').message, /could not be confirmed/);
  await app.tap('Send private report');
  app.tap('Misleading');
  await app.tap('Send private report');
  const ids = app.calls.map(c => c.payload.client_report_id);
  assert.equal(ids[1], ids[0]);
  assert.notEqual(ids[2], ids[1]);
  assert.equal(app.calls[2].payload.message, '[AI report · Trade explanation] Misleading');
});

test('leaving a report aborts a pending delivery', async () => {
  const app = mount();
  app.flag();
  const delivery = app.tap('Send private report');
  app.unmount();
  assert.equal(app.calls[0].signal.aborted, true);
  await delivery;
});

test('the sheet and Stop waiting dismiss an in-flight report without discarding the draft or disrupting a retry', async () => {
  for (const method of ['sheet', 'button']) {
    const deliveries = [];
    const app = mount(() => new Promise(resolve => deliveries.push(resolve)));
    app.flag();
    app.item('Details (optional)').onChangeText('Check the wording.');
    const first = app.tap('Send private report');
    if (method === 'sheet') app.render().find(node => node.type === 'Sheet').onClose();
    else app.tap('Stop waiting');
    assert.equal(app.calls[0].signal.aborted, true);
    assert.equal(app.item('Send private report'), undefined);
    app.tap('Report AI response');
    assert.equal(app.item('Details (optional)').value, 'Check the wording.');
    const second = app.tap('Send private report');
    assert.equal(app.calls[1].payload.client_report_id, app.calls[0].payload.client_report_id);
    deliveries[0]({ error: null });
    await first;
    assert.equal(app.item('Send private report').busy, true);
    await app.tap('Send private report');
    assert.equal(app.calls.length, 2);
    deliveries[1]({ error: null });
    await second;
    assert.equal(app.item('Report AI response'), undefined);
  }
});

test('a stalled credential or delivery request cannot lock the form past the feedback deadline', async () => {
  let timeout;
  const app = mount(n => n === 1 ? new Promise(() => {}) : { error: null }, 'Trade explanation', {
    setTimeout(fn, ms) { assert.equal(ms, 15000); timeout = fn; return fn; }, clearTimeout() {},
  });
  app.flag();
  const stalled = app.tap('Send private report');
  timeout();
  await stalled;
  assert.equal(app.calls[0].signal.aborted, true);
  assert.equal(app.item('Send private report').busy, false);
  assert.match(app.render().find(n => n.type === 'ErrorState').message, /could not be confirmed/);
  await app.tap('Send private report');
  assert.equal(app.calls[0].payload.client_report_id, app.calls[1].payload.client_report_id);
  assert.equal(app.item('Report AI response'), undefined);
});
