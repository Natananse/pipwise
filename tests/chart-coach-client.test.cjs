const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const flush = () => new Promise(resolve => setImmediate(resolve));
const member = { user: { id: 'member-a' } };
const input = { symbol: 'EUR/USD', timeframe: '1h', strategy: 'SMC', context: '' };
const upload = { name: 'chart.png', mimeType: 'image/png', base64: 'aW1hZ2U=', uri: 'data:image/png;base64,aW1hZ2U=', size: 5 };
const review = { review: 'Observable chart details and conditional scenarios.', source: 'OpenAI', generatedAt: 1800000000000 };

function harness({ platform = 'android', env = { EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://pipwise.example/native-auth.html' } } = {}) {
  let session = member;
  let token = async () => 'signed-token';
  let reply = async () => ({ ok: true, json: async () => review });
  const listeners = new Set(), requests = [];
  const codec = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/tradeCoach.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: codec, exports: codec.exports });
  const imports = {
    './tradeCoach': codec.exports,
    'react-native': { Platform: { OS: platform } },
    './startupTasks': { withStartupTimeout: value => value },
    './neonAuth': {
      getAuthSession: async () => session,
      getBackendCredentials: async expected => {
        assert.equal(expected, session.user.id);
        return { accountId: expected, token: await token(), sessionToken: 'SESSION_PROOF_PLACEHOLDER' };
      },
      subscribeAuth: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/chartCoachClient.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module, exports: module.exports, URL, AbortController, process: { env },
    fetch: async (url, options) => { requests.push({ url, options }); return reply(url, options); },
    require: name => { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; },
  });
  return { api: module.exports, requests, listeners, setToken: value => { token = value; }, setReply: value => { reply = value; },
    emit(next) { session = next; listeners.forEach(listener => listener(next)); },
    call: (signal = new AbortController().signal) => module.exports.reviewChartPhoto(input, upload, signal, member.user.id, 'openai'),
  };
}

test('photo requests bind to the initiating account and send consent and only image/prompt fields', async () => {
  for (const platform of ['android', 'web']) {
    const h = harness({ platform });
    assert.deepEqual(JSON.parse(JSON.stringify(await h.call())), review);
    assert.equal(h.requests[0].url, platform === 'web' ? '/api/chart-coach' : 'https://pipwise.example/api/chart-coach');
    assert.equal(h.requests[0].options.headers.Authorization, 'Bearer signed-token');
    assert.equal(h.requests[0].options.redirect, 'error');
    assert.equal(h.requests[0].options.headers['X-Pipwise-Session'], 'SESSION_PROOF_PLACEHOLDER');
    assert.deepEqual(JSON.parse(h.requests[0].options.body), { input, image: { mimeType: upload.mimeType, base64: upload.base64 }, consent: true, provider: 'openai' });
    assert.equal(h.listeners.size, 0);
  }
});

test('photo reviews reject a paid provider before upload and reject a mismatched reply', async () => {
  const h = harness();
  await assert.rejects(h.api.reviewChartPhoto(input, upload, new AbortController().signal, member.user.id, 'gemini'), /unavailable/);
  assert.equal(h.requests.length, 0);
  h.setReply(async () => ({ ok: true, json: async () => ({ ...review, source: 'Google Gemini' }) }));
  await assert.rejects(h.call(), /provider could not be verified/);
});

test('switching accounts or canceling during token acquisition never uploads the previous image', async () => {
  for (const action of ['switch', 'sign-out', 'cancel']) {
    const h = harness();
    const controller = new AbortController();
    let release;
    h.setToken(() => new Promise(resolve => { release = resolve; }));
    const pending = h.call(controller.signal);
    await flush();
    if (action === 'cancel') controller.abort();
    else h.emit(action === 'sign-out' ? null : { user: { id: 'member-b' } });
    release('another-session-token');
    await assert.rejects(pending, action === 'cancel' ? /canceled/ : /account changed/);
    assert.equal(h.requests.length, 0);
    assert.equal(h.listeners.size, 0);
  }
});

test('an already changed account and an already canceled request fail before any upload', async () => {
  const changed = harness(); changed.emit({ user: { id: 'member-b' } });
  await assert.rejects(changed.call(), /account changed/);
  assert.equal(changed.requests.length, 0);
  const canceled = harness(); const controller = new AbortController(); controller.abort();
  await assert.rejects(canceled.call(controller.signal), /canceled/);
  assert.equal(canceled.requests.length, 0);
  assert.equal(canceled.listeners.size, 0);
});

test('account changes abort in-flight uploads and suppress late responses even if fetch ignores abort', async () => {
  const h = harness(); let release;
  h.setReply(() => new Promise(resolve => { release = resolve; }));
  const pending = h.call(); await flush();
  h.emit({ user: { id: 'member-b' } });
  assert.equal(h.requests[0].options.signal.aborted, true);
  release({ ok: true, json: async () => review });
  await assert.rejects(pending, /account changed/);
  assert.equal(h.listeners.size, 0);
});

test('same-account refreshes do not cancel a review and failures always release the auth subscription', async () => {
  const h = harness(); let release;
  h.setToken(() => new Promise(resolve => { release = resolve; }));
  const pending = h.call(); await flush(); h.emit({ user: { id: member.user.id } }); release('refreshed-token');
  await pending;
  assert.equal(h.requests[0].options.signal.aborted, false);
  h.setToken(async () => { throw new Error('Unavailable'); });
  await assert.rejects(h.call(), /Unavailable/);
  assert.equal(h.listeners.size, 0);
});

test('malformed, empty and oversized service responses cannot become status or a chart report', async () => {
  for (const value of [null, [], {}, { available: true, monthlyLimit: 0, message: 'Connected' }, { available: true, monthlyLimit: 51, message: 'Connected' }]) {
    const h = harness(); h.setReply(async () => ({ ok: true, json: async () => value }));
    await assert.rejects(h.api.getCoachStatus(new AbortController().signal), /connection could not be checked/);
  }
  for (const value of [null, [], {}, { ...review, review: ' ' }, { ...review, review: 'x'.repeat(16001) }, { ...review, generatedAt: NaN }, { ...review, generatedAt: 0 }]) {
    const h = harness(); h.setReply(async () => ({ ok: true, json: async () => value }));
    await assert.rejects(h.call(), /incomplete review/);
    assert.equal(h.listeners.size, 0);
  }
});

test('provider status explicitly distinguishes owner-funded OpenAI from subscription-gated Gemini', async () => {
  for (const [provider, requiresSubscription] of [['openai', false], ['gemini', true]]) {
    const h = harness(); const status = { available: true, provider, requiresSubscription, monthlyLimit: 10, message: 'Connected' };
    h.setReply(async () => ({ ok: true, json: async () => status }));
    const visible = await h.api.getCoachStatus(new AbortController().signal);
    if (requiresSubscription) {
      assert.equal(visible.available, false);
      assert.equal(visible.provider, null);
      assert.notEqual(visible.message, status.message);
    } else assert.deepEqual(JSON.parse(JSON.stringify(visible)), status);
    h.setReply(async () => ({ ok: true, json: async () => ({ ...status, requiresSubscription: !requiresSubscription }) }));
    await assert.rejects(h.api.getCoachStatus(new AbortController().signal), /connection could not be checked/);
  }
});

const facts = { result: 'fees-reversed-gain', side: 'buy' };
const service = { provider: 'openai', available: true, supportsTradeReview: true, requiresSubscription: false, monthlyLimit: 10, message: 'Online' };
const copy = { summary: 'Costs outweighed a positive move and left a net loss.', question: 'What would the result have been with no price movement?' };
test('trade preview matches the exact body and unavailable, malformed or unapproved requests never connect', async () => {
  const h = harness();
  const send = (input, status, consent) => h.api.reviewTrade(input, status, consent, new AbortController().signal, member.user.id);
  await assert.rejects(send(facts, service, false), /consent/);
  await assert.rejects(send(facts, { ...service, available: false }, true), /unavailable/);
  await assert.rejects(send(facts, { ...service, requiresSubscription: true }, true), /unavailable/);
  await assert.rejects(send(facts, { ...service, requiresSubscription: undefined }, true), /unavailable/);
  await assert.rejects(send(facts, { ...service, provider: 'gemini' }, true), /unavailable/);
  await assert.rejects(send(facts, { ...service, supportsTradeReview: undefined }, true), /unavailable/);
  await assert.rejects(send({ ...facts, note: 'private' }, service, true), /unavailable/);
  assert.equal(h.requests.length, 0);
  h.setReply(async () => ({ ok: true, json: async () => ({ ...review, review: JSON.stringify(copy) }) }));
  const preview = h.api.tradeReviewPayload(facts, service);
  assert.deepEqual(JSON.parse(JSON.stringify(await send(facts, service, true))), copy);
  assert.equal(h.requests[0].options.body, JSON.stringify(preview));
  assert.deepEqual(JSON.parse(h.requests[0].options.body), { kind: 'trade', provider: 'openai', consent: true, input: facts });
});

test('client rejects unsupported model replies even on HTTP success and cancels requests across account changes', async () => {
  const h = harness();
  const send = () => h.api.reviewTrade(facts, service, true, new AbortController().signal, member.user.id);
  for (const invalid of [
    { review: JSON.stringify({ ...copy, summary: 'The result stayed positive after costs.' }) },
    { review: JSON.stringify({ ...copy, question: 'Sell now?' }) },
    { review: JSON.stringify(copy), source: 'Google Gemini' }, { review: '{"summary":"$500"}' },
  ]) {
    h.setReply(async () => ({ ok: true, json: async () => ({ ...review, ...invalid }) }));
    await assert.rejects(send(), /verified/);
  }
  const held = Promise.withResolvers();
  h.setToken(() => held.promise);
  const pending = send();
  await flush();
  h.emit({ user: { id: 'another-member' } });
  held.resolve('token');
  await assert.rejects(pending, /account changed/);
  assert.equal(h.requests.length, 4);
  assert.equal(h.listeners.size, 0);
});
