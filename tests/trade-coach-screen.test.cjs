const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const facts = { result: 'fees-reversed-gain', side: 'buy' };
const service = { available: true, supportsTradeReview: true, provider: 'openai', requiresSubscription: false, monthlyLimit: 10 };

function mount({ status = service, configured = true, signedIn = true, failure = false, am = false } = {}) {
  let cursor = 0, checked = 0;
  const slots = [], calls = [], effects = [], bounds = [];
  const react = {
    createElement: (type, props, ...children) => typeof type === 'function' ? type(props) : ({ type, ...props, children }),
    useEffect(effect) { if (!effects.length) effects.push(effect()); },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useState(initial) {
      const key = cursor++;
      if (!(key in slots)) slots[key] = initial;
      return [slots[key], next => { slots[key] = typeof next === 'function' ? next(slots[key]) : next; }];
    },
  };
  react.default = react;
  const imports = {
    '../lib/tradeCoach': require('./support/local.cjs').local()('src/lib/tradeCoach'),
    react, 'react-native': { View: 'View' }, './design': { Label: 'Label', AppButton: 'Button' },
    './CoachReport': { CoachReport: 'CoachReport' },
    '../lib/session': { useSession: () => ({ session: signedIn ? { user: { id: 'member' } } : null }) },
    '../lib/startupTasks': { withStartupTimeout: (task, message, ms) => { bounds.push(ms); return task; } },
    '../lib/chartCoachClient': {
      hasCoachEndpoint: () => configured,
      getCoachStatus: async () => { checked++; return status; },
      tradeReviewPayload: (input, data) => ({ input, provider: data.provider, consent: true, kind: 'trade' }),
      reviewTrade: async (...args) => {
        calls.push(args);
        if (failure) throw new Error('Unsupported provider data must stay hidden');
        return { summary: 'The move was favorable, but fees erased the gain.', question: 'How does the result change when you include both fees?' };
      },
    },
  };
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(fs.readFileSync('src/components/TradeCoach.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, AbortController, require: name => {
    assert.ok(name in imports, name); return imports[name];
  } });
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : !node || typeof node !== 'object' ? [] : [node, ...nodes(node.children)];
  const render = () => { cursor = 0; return nodes(module.exports.TradeCoach({ facts, am, answerFor: topic => 'Device calculation ' + topic + ' $0.99' })); };
  const action = label => render().find(node => node.label === label)?.onPress;
  const labels = () => render().filter(node => node.type === 'Label').map(node => node.children.join('')).join(' ');
  return { action, labels, calls, bounds, report: () => render().find(node => node.type === 'CoachReport'),
    checked: () => checked, unmount: () => effects.forEach(cleanup => cleanup()) };
}

test('demo and disconnected installs have no AI control, and an availability check sends no trade data', async () => {
  for (const options of [{ signedIn: false }, { configured: false }]) {
    const h = mount(options);
    assert.equal(h.action('Check AI availability'), undefined);
    assert.equal(h.checked(), 0);
    assert.equal(h.calls.length, 0);
  }
  for (const status of [
    { ...service, available: false }, { ...service, supportsTradeReview: false },
    { ...service, provider: 'gemini' }, { ...service, requiresSubscription: true },
  ]) {
    const h = mount({ status });
    await h.action('Check AI availability')();
    assert.equal(h.checked(), 1);
    assert.equal(h.calls.length, 0);
    assert.equal(h.action('I agree · Send once to OpenAI'), undefined);
    assert.equal(h.action('I agree · Send once to Google Gemini'), undefined);
    assert.match(h.labels(), /unavailable/);
    assert.doesNotMatch(h.labels(), /\bPro\b|Elite|subscription/i);
  }
});

test('optional AI preview, decline, double tap, timeout protection and offline fallback keep consent per request', async () => {
  for (const failure of [false, true]) {
    const h = mount({ failure });
    const check = h.action('Check AI availability');
    assert.equal(h.checked(), 0);
    await check();
    assert.match(h.labels(), /fees-reversed-gain/);
    assert.doesNotMatch(h.labels(), /member/);
    assert.equal(h.calls.length, 0);
    h.action('Keep this offline')();
    assert.equal(h.calls.length, 0);
    await h.action('Check AI availability')();
    const send = h.action('I agree · Send once to OpenAI');
    await Promise.all([send(), send()]);
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0][0], facts);
    assert.equal(h.calls[0][2], true);
    assert.equal(h.calls[0][4], 'member');
    assert.deepEqual(h.bounds, [8000, 8000, 75000]);
    assert.doesNotMatch(h.labels(), /Unsupported provider data/);
    assert.match(h.labels(), failure ? /local explanation is unchanged/ : /include both fees/);
    assert.equal(h.report()?.surface, failure ? undefined : 'Trade explanation');
    if (!failure) assert.deepEqual(Object.keys(h.report()).sort(), ['accountId','children','key','surface','type']);
    h.unmount();
  }
});

test('decline invalidates the preview and a verified learning question reveals its numbers only on demand', async () => {
  const h = mount();
  await h.action('Check AI availability')();
  const old = h.action('I agree · Send once to OpenAI');
  h.action('Keep this offline')();
  await old();
  assert.equal(h.calls.length, 0);
  await h.action('Check AI availability')();
  const approve = h.action('I agree · Send once to OpenAI');
  await old();
  assert.equal(h.calls.length, 0);
  await approve();
  await approve();
  assert.equal(h.calls.length, 1);
  assert.doesNotMatch(h.labels(), /Device calculation/);
  h.action('Check with my numbers')();
  assert.match(h.labels(), /Device calculation fees \$0.99/);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(Object.keys(h.calls[0][0]).sort(), ['result', 'side']);
});

test('Amharic coach keeps the approved categorical payload and localizes the verified prompt', async () => {
  const h = mount({ am: true });
  await h.action('የAI አገልግሎት መኖሩን አረጋግጥ')();
  assert.match(h.labels(), /fees-reversed-gain/);
  await h.action('እስማማለሁ · አንድ ጊዜ ወደ OpenAI ላክ')();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], facts);
  assert.match(h.labels(), /ክፍያዎች/);
  assert.doesNotMatch(h.labels(), /The move was favorable/);
  h.action('በእኔ ቁጥሮች አስላ')();
  assert.match(h.labels(), /Device calculation fees/);
});

test('the size exercise stays offline and connected options remain readable by installed clients', () => {
  const { tradeCopyOptions, studyQuestions, parseTradeCopy } = require('./support/local.cjs').local()('src/lib/tradeCoach');
  for (const side of ['buy', 'sell']) {
    const input = { ...facts, side };
    const { questions, summaries } = tradeCopyOptions(input);
    assert.equal(questions.length, 3);
    for (const question of questions) assert.ok(parseTradeCopy(input, JSON.stringify({ summary: summaries[0], question })));
    const local = studyQuestions(side).size;
    assert.equal(parseTradeCopy(input, JSON.stringify({ summary: summaries[0], question: local })), null);
  }
});
