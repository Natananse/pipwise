const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

function form({ pending = null, params = {}, ready = true } = {}) {
  const slots = [], effects = [], routes = [], requests = [];
  let cursor, tree, back, cleanup;
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useCallback: fn => fn,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = value; }];
    },
    useRef(initial) { return react.useState({ current: initial })[0]; },
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, index) => value !== slots[i][index])) effects.push(fn);
      slots[i] = deps;
    },
  };
  react.default = react;
  const session = {
    ready,
    beginPasswordRecovery(input) { pending = input; },
    takePasswordRecovery() { const input = pending; pending = null; return input; },
    clearPasswordRecovery() { pending = null; },
  };
  const Screen = local({
    react, 'react-native': { View: 'view', Platform: { OS: 'android' },
      BackHandler: { addEventListener(event, fn) {
        assert.equal(event, 'hardwareBackPress');
        back = fn;
        return { remove: () => { back = undefined; } };
      } },
    },
    'expo-router': {
      useLocalSearchParams: () => params,
      useFocusEffect(fn) { cleanup?.(); cleanup = fn(); },
      router: { dismissTo(value) { routes.push(value); }, replace(value) { routes.push(value); params = {}; } },
    },
    '../components/AuthFlowScreen': { AuthFlowScreen: 'form' },
    '../components/design': { AppButton: 'button', AppInput: 'input', Label: 'text' },
    '../lib/session': { useSession: () => session },
    '../lib/workspace': { useWorkspace: () => ({ t: value => value }) },
    '../lib/neonAuth': { resetPassword: async (...args) => { requests.push(args); }, requestPasswordReset: async email => { requests.push(['resend', email]); } },
    '../lib/startupTasks': { withStartupTimeout: value => value },
  })('src/app/reset-password').default;
  function render() {
    cursor = 0;
    tree = Screen();
    effects.splice(0).forEach(effect => effect());
  }
  function field(label, node = tree) {
    if (!node || typeof node !== 'object') return;
    if (node.props?.label === label) return node.props;
    for (const child of node.children ?? []) {
      const found = field(label, child);
      if (found) return found;
    }
  }
  render(); render(); render();
  return {
    routes, requests, field, render,
    back: () => back(), text: () => JSON.stringify(tree),
    pending: () => pending,
    ready() { session.ready = true; render(); render(); },
    enter(label, value) { field(label).onChangeText(value); render(); },
    async save() {
      this.enter('New password', 'example-password');
      this.enter('Confirm new password', 'example-password');
      field('Save new password').onPress();
      await new Promise(resolve => setImmediate(resolve));
      render();
      assert.equal(tree.props.title, 'Password updated');
    },
  };
}

test('reset waits for cold-start restoration and consumes a callback token once without redisplaying it', async () => {
  const input = { token: 'reset-link-token' };
  const h = form({ pending: input, ready: false });
  assert.equal(h.pending(), input);
  h.ready();
  assert.equal(h.pending(), null);
  assert.equal(h.field('Recovery code'), undefined);
  await h.save();
  assert.deepEqual(h.requests, [['reset-link-token', 'example-password', undefined]]);
  assert.deepEqual(h.routes, []);
});

test('email-code recovery uses the local handoff and accepts a replacement email after a reload', async () => {
  for (const pending of [null, { email: 'member@example.test' }]) {
    const h = form({ pending });
    assert.equal(h.field('Account email').value, pending?.email || '');
    if (!pending) h.enter('Account email', 'member@example.test');
    h.enter('Recovery code', '123456');
    await h.save();
    assert.deepEqual(h.requests, [['123456', 'example-password', 'member@example.test']]);
    assert.deepEqual(h.routes, []);
  }
});

test('older direct reset links clear the address bar while preserving their one-use credential', async () => {
  const h = form({ params: { token: 'older-reset-token' } });
  assert.deepEqual(h.routes, ['/reset-password']);
  assert.equal(h.field('Recovery code'), undefined);
  await h.save();
  assert.deepEqual(h.requests, [['older-reset-token', 'example-password', undefined]]);
});

test('recovery supports autofill, grouped paste, visibility controls and Android Back', async () => {
  const h = form({ pending: { email: 'member@example.test' } });
  assert.equal(h.field('Recovery code').autoComplete, 'email-otp');
  h.enter('Recovery code', '123-45');
  h.field('Save new password').onPress();
  h.render();
  assert.match(h.text(), /six-digit code/);
  assert.deepEqual(h.requests, []);
  h.enter('Recovery code', ' ۰۱۲ ٣٤٥ ');
  assert.equal(h.field('Recovery code').value, '012345');
  h.field('Show password').onPress();
  h.render();
  for (const key of ['New password', 'Confirm new password']) assert.equal(h.field(key).secureTextEntry, false);
  h.field('Hide password').onPress();
  h.render();
  for (const key of ['New password', 'Confirm new password']) assert.equal(h.field(key).secureTextEntry, true);
  await h.save();
  assert.deepEqual(h.requests, [['012345', 'example-password', 'member@example.test']]);
  assert.equal(h.back(), true);
  assert.deepEqual(h.routes, ['/auth']);
});

test('changing the recovery email invalidates an old code and duplicate taps issue one request', async () => {
  const h = form({ pending: { email: 'old@example.test' } });
  h.enter('Recovery code', '654321');
  h.enter('Account email', 'new@example.test');
  assert.equal(h.field('Recovery code').value, '');
  h.enter('Recovery code', '123456');
  h.enter('New password', 'new-password');
  h.enter('Confirm new password', 'new-password');
  const save = h.field('Save new password').onPress;
  save();
  save();
  assert.equal(h.back(), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.routes, []);
  assert.deepEqual(h.requests, [['123456', 'new-password', 'new@example.test']]);
});

test('requesting a fresh code marks only resend as busy and disables saving meanwhile', async () => {
  const h = form({ pending: { email: 'a@example.test' } });
  h.field('Request another code').onPress();
  h.render();
  assert.equal(h.field('Request another code').busy, true);
  assert.equal(h.field('Save new password').busy, false);
  assert.equal(h.field('Save new password').disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  h.render();
  assert.equal(h.field('Save new password').disabled, false);
  assert.deepEqual(h.requests, [['resend', 'a@example.test']]);
});
