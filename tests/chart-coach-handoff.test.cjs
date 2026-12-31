const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function load(file, imports = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText, { module, exports: module.exports, TextEncoder, AbortController, ...globals,
    require: name => { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; } });
  return module.exports;
}
const types = load('src/lib/marketTypes.ts', { './market': load('src/lib/market.ts') });
const review = load('src/lib/chartReview.ts', { './marketTypes': types });
const handoff = load('src/lib/chartCoachHandoff.ts', { './chartReview': review });
const now = Date.now();
const bars = Array.from({ length: 100 }, (_, i) => ({ time: now - (100 - i) * 3600000, open: 100, high: 101, low: 99, close: 100 }));
const input = { symbol: 'EUR/USD', timeframe: '1h', strategy: 'SMC', context: 'Unverified CPI notes' };

test('manual file prompt includes the local study and only its last sixty completed candles', () => {
  const report = review.reviewCandles(bars, input, 'private-filename@example.test.csv', now);
  const forming = { time: now - 1, open: 900, high: 999, low: 800, close: 950 };
  const prompt = handoff.buildChartCoachHandoff({ input, report, candles: [...bars, forming], simulated: true });
  assert.match(prompt, /100 completed candles/);
  assert.match(prompt, /60 of 100 studied candles; not the full file/);
  assert.match(prompt, /simulated practice prices/);
  assert.match(prompt, /unverified context/);
  assert.match(prompt, /not an AI result/);
  assert.ok(prompt.includes(input.context));
  const csv = prompt.split('time,open,high,low,close\n')[1].split('\n\n')[0].split('\n');
  assert.equal(csv.length, 60);
  assert.ok(csv[0].startsWith(new Date(bars[40].time).toISOString()));
  assert.ok(!csv.some(row => row.startsWith(`${new Date(forming.time).toISOString()},`)));
  assert.ok(!prompt.includes('private-filename@example.test.csv'), 'filenames may contain personal information');
});

test('photo and empty prompts require a manual attachment and never claim a chart was analyzed', () => {
  const report = review.reviewCandles(bars, input, 'private.csv', now);
  const photo = handoff.buildChartCoachHandoff({ input, report, candles: bars, photo: true });
  assert.match(photo, /attach the original chart image separately/);
  assert.match(photo, /has not transferred this image/);
  assert.ok(!photo.includes('time,open,high,low,close'));
  assert.ok(!photo.includes('On-device study'));
  const empty = handoff.buildChartCoachHandoff({ input: { ...input, context: '' } });
  assert.match(empty, /Ask for it before making chart-specific observations/);
  assert.ok(!empty.includes('My fundamental notes'));
  assert.throws(() => handoff.buildChartCoachHandoff({ input: { ...input, timeframe: 'invalid' } }));
});

const freeProvider = { available: true, provider: 'openai', requiresSubscription: false, monthlyLimit: 10, message: 'Connected' };

function screen({ signedIn = false, language = 'en', history = [], photoReview, coachStatus = { available: false, provider: null, requiresSubscription: false, monthlyLimit: 10, message: 'Disabled' } } = {}) {
  const slots = [], effects = [], calls = [];
  const timers = new Map();
  let cursor = 0, tree;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) { const i = cursor++; const slot = slots[i] ||= { value: initial }; return [slot.value, value => { slot.value = typeof value === 'function' ? value(slot.value) : value; }]; },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useEffect(effect, dependencies) {
      const i = cursor++;
      if (!slots[i] || dependencies.some((value, j) => value !== slots[i].dependencies[j])) {
        const previous = slots[i]; slots[i] = { dependencies };
        effects.push(() => { previous?.cleanup?.(); slots[i].cleanup = effect(); });
      }
    },
  };
  react.default = react;
  const imports = {
    react,
    'expo-router': { router: { back() {}, push: value => calls.push({ route: value }) } },
    'expo-linking': { openURL: async value => calls.push({ url: value }) },
    'react-native': { ...Object.fromEntries(['Image', 'KeyboardAvoidingView', 'Pressable', 'ScrollView', 'Text', 'View'].map(value => [value, value])), Platform: { OS: 'android' }, useWindowDimensions: () => ({ width: 390, height: 844 }),
      Share: { dismissedAction: 'dismissedAction', share: async value => { calls.push({ share: value }); return { action: 'sharedAction' }; } } },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) },
    '../components/design': Object.fromEntries(['AppButton', 'AppInput', 'Badge', 'Chip', 'ErrorState', 'GlassCard', 'Icon', 'Label', 'Row'].map(value => [value, value])),
    '../components/TradingChart': { TradingChart: 'TradingChart' },
    '../components/CoachReport': { CoachReport: 'CoachReport' },
    '../components/ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars' },
    '../lib/chartCoachClient': {
      getCoachStatus: async () => coachStatus,
      reviewChartPhoto: async (_input, _upload, signal, account, provider) => {
        calls.push({ connectedReview: { account, provider } });
        return photoReview ? photoReview(signal) : { review: 'A completed study', source: 'OpenAI', generatedAt: now };
      },
    },
    '../lib/chartCoachHandoff': handoff,
    '../lib/chartReview': review,
    '../lib/chartUploads': { pickChartUpload: async ({ allowImages }) => allowImages
      ? { name: 'private-photo.png', base64: 'PRIVATE_IMAGE_BYTES', uri: 'data:image/png;base64,PRIVATE_IMAGE_BYTES', size: 100, mimeType: 'image/png' }
      : { name: 'local.csv', text: JSON.stringify(bars), size: 200 } },
    '../lib/demoMarket': { demoMarket: { getSeries: (symbol, timeframe) => {
      const span = types.timeframeMilliseconds[timeframe];
      // The snapshot predates a boundary that the device clock has passed.
      const receivedAt = now - 2 * span;
      const history = bars.map((bar, i) => ({ ...bar, time: receivedAt - (bars.length - i) * span }));
      return { receivedAt, candles: [...history, { ...bars[0], time: receivedAt, high: 999 }] };
    } } },
    '../lib/market': { assets: [{ symbol: 'EUR/USD' }] },
    '../lib/marketTypes': types,
    '../lib/workspace': { useWorkspace: () => ({ language, wallet: { history } }) },
    '../lib/session': { useSession: () => ({ session: signedIn ? { user: { id: 'verified-free-account' } } : null }) },
    '../lib/theme': { useTheme: () => ({ colors: { bg:'#F6F8FC',darkBg:'#091427' } }) },
    '../lib/responsiveLayout': load('src/lib/responsiveLayout.ts'),
  };
  const app = load('src/app/chart-coach.tsx', imports, {
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  function expand(value) {
    if (Array.isArray(value)) return value.map(expand);
    if (!value || typeof value !== 'object') return value;
    if (typeof value.type === 'function') return expand(value.type(value.props));
    return { ...value, props: { ...value.props, children: expand(value.props.children) } };
  }
  const render = () => { cursor = 0; tree = expand(app.default()); effects.splice(0).forEach(effect => effect()); };
  const visit = (value, predicate) => {
    if (Array.isArray(value)) { for (const child of value) { const found = visit(child, predicate); if (found) return found; } return null; }
    if (!value || typeof value !== 'object') return null;
    return predicate(value) ? value : visit(value.props?.children, predicate);
  };
  render();
  return { calls,
    timeout() { for (const [fn, ms] of timers) if (ms === 60000) fn(); render(); },
    error: () => visit(tree, node => node.type === 'ErrorState')?.props.message,
    async flush() { await new Promise(resolve => setImmediate(resolve)); render(); },
    hasButton: label => !!visit(tree, node => node.type === 'AppButton' && node.props.label === label),
    queued: label => visit(tree, node => node.type === 'AppButton' && node.props.label === label)?.props.onPress,
    buttonDisabled: label => visit(tree, node => node.type === 'AppButton' && node.props.label === label)?.props.disabled,
    changeNotes(value) {
      const input = visit(tree, node => node.type === 'AppInput' && node.props.label === 'Fundamental notes (optional)');
      input.props.onChangeText(value); render();
    },
    async press(label, taps = 1) {
      const button = visit(tree, node => node.type === 'AppButton' && node.props.label === label);
      assert.ok(button, `Missing button ${label}`); assert.ok(!button.props.disabled && !button.props.busy);
      for (let i = 0; i < taps; i++) button.props.onPress();
      await new Promise(resolve => setImmediate(resolve)); render();
    },
    chart: () => visit(tree, node => node.type === 'TradingChart'),
    report: () => visit(tree, node => node.type === 'CoachReport'),
    select(label) {
      const chip = visit(tree, node => node.type === 'Chip' && node.props.label === label);
      assert.ok(chip);
      chip.props.onPress(); render();
    },
    prompt: () => visit(tree, node => node.type === 'Text' && node.props.accessibilityLabel === 'ChatGPT study prompt'),
    consent() {
      const checkbox = visit(tree, node => node.type === 'Pressable' && node.props.accessibilityRole === 'checkbox');
      assert.ok(checkbox && !checkbox.props.disabled, 'Consent must be available'); checkbox.props.onPress(); render();
    },
  };
}

test('free users share text only and open the official ChatGPT root through separate explicit actions', async () => {
  const app = screen({ signedIn: true, coachStatus: freeProvider });
  await app.flush();
  assert.equal(app.calls.length, 0, 'nothing is shared or opened on mount');
  await app.press('Choose chart image');
  await app.press('Photos');
  await app.press('Prepare ChatGPT prompt');
  assert.equal(app.calls.length, 0, 'preparing a prompt stays on-device');
  assert.equal(app.prompt().props.selectable, true);
  await app.press('Share text prompt');
  assert.equal(app.calls.length, 1);
  assert.deepEqual(Object.keys(app.calls[0].share).sort(), ['message', 'title']);
  assert.match(app.calls[0].share.message, /attach the original chart image separately/);
  assert.ok(!JSON.stringify(app.calls).includes('PRIVATE_IMAGE_BYTES'));
  assert.ok(!JSON.stringify(app.calls).includes('private-photo.png'));
  await app.press('Open ChatGPT');
  assert.deepEqual(app.calls[1], { url: 'https://chatgpt.com/' });
});

test('a configured owner-funded OpenAI review is accessible to verified free accounts only after consent', async () => {
  const app = screen({ signedIn: true, coachStatus: freeProvider });
  await app.flush();
  await app.press('Choose chart image');
  await app.press('Photos');
  assert.equal(app.calls.length, 0);
  assert.equal(app.report(), null);
  app.consent();
  await app.press('Request connected photo review', 2);
  assert.deepEqual(app.calls, [{ connectedReview: { account: 'verified-free-account', provider: 'openai' } }]);
  assert.equal(app.buttonDisabled('Request connected photo review'), true, 'consent is for one review');
  assert.equal(app.report().props.surface, 'Chart photo');
  assert.deepEqual(Object.keys(app.report().props).sort(), ['accountId', 'children', 'key', 'surface']);
  app.changeNotes('new study');
  assert.equal(app.report(), null);
  app.changeNotes('');
  assert.equal(app.report(), null, 'undo cannot revive a stale response');
});

test('demo, disabled and ineligible accounts keep local studies and text-only sharing with local previews and no remote review', async () => {
  for (const options of [
    {}, { signedIn: true }, { coachStatus: freeProvider },
    { signedIn: true, coachStatus: { ...freeProvider, provider: 'gemini' } },
    { signedIn: true, coachStatus: { ...freeProvider, requiresSubscription: true } },
  ]) {
    const app = screen(options);
    await app.flush();
    assert.equal(app.hasButton('Choose chart image'), true);
    await app.press('Choose chart image'); await app.press('Files');
    assert.equal(app.hasButton('Replace image'), true);
    assert.equal(app.calls.length, 0);
    assert.equal(app.hasButton('Request connected photo review'), false);
    await app.press('Prepare ChatGPT prompt');
    assert.match(app.prompt().props.children[0], /attach the original chart image separately/);
    await app.press('Share text prompt');
    assert.deepEqual(Object.keys(app.calls[0].share).sort(), ['message', 'title']);
    await app.press('Remove');
    await app.press('Import CSV or JSON');
    await app.press('Analyze candle file · free');
    assert.ok(app.chart());
    assert.equal(app.calls.length, 1);
  }
});

test('changing and restoring the study clears consent and discards late replies without interrupting a retry', async () => {
  const pending = [];
  const app = screen({ signedIn: true, coachStatus: freeProvider,
    photoReview: signal => new Promise(resolve => pending.push({ signal, resolve })) });
  await app.flush();
  await app.press('Choose chart image');
  await app.press('Photos');
  app.consent();
  app.changeNotes('Changed notes');
  app.changeNotes('');
  assert.equal(app.buttonDisabled('Request connected photo review'), true);
  assert.equal(app.calls.length, 0);
  app.consent();
  await app.press('Request connected photo review');
  assert.ok(app.hasButton('Cancel review'));
  app.select('1m');
  app.select('1h');
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(app.hasButton('Cancel review'), false);
  assert.equal(app.buttonDisabled('Request connected photo review'), true);
  app.consent();
  await app.press('Request connected photo review');
  pending[0].resolve({ review: 'old', source: 'OpenAI', generatedAt: now });
  await app.flush();
  assert.equal(app.report(), null);
  assert.ok(app.hasButton('Cancel review'));
  pending[1].resolve({ review: 'new', source: 'OpenAI', generatedAt: now + 1 });
  await app.flush();
  assert.equal(app.report().props.key, now + 1);
  assert.equal(app.hasButton('Cancel review'), false);
});

test('cancel and timeout release the photo review even if the request ignores its abort signal', async () => {
  const pending = [];
  const app = screen({ signedIn: true, coachStatus: freeProvider,
    photoReview: signal => new Promise(resolve => pending.push({ signal, resolve })) });
  await app.flush();
  await app.press('Choose chart image');
  await app.press('Photos');
  app.consent();
  await app.press('Request connected photo review');
  await app.press('Cancel review');
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(app.hasButton('Cancel review'), false);
  app.consent();
  await app.press('Request connected photo review');
  app.timeout();
  assert.equal(pending[1].signal.aborted, true);
  assert.equal(app.hasButton('Cancel review'), false);
  assert.match(app.error(), /timed out/);
  for (const item of pending) item.resolve({ review: 'late', source: 'OpenAI', generatedAt: now });
  await app.flush();
  assert.equal(app.report(), null);
  assert.equal(app.buttonDisabled('Request connected photo review'), true);
});

test('a simulated study follows timeframe selection and never promotes the paused forming bar', async () => {
  const app = screen();
  await app.press('Try a simulated example');
  for (const frame of types.marketTimeframes) {
    app.select(frame);
    await app.press('Analyze candle file · free');
    const { timeframe, candles, onTimeframeChange } = app.chart().props.external;
    assert.equal(timeframe, frame);
    assert.equal(candles.length, 100);
    assert.equal(candles[1].time - candles[0].time, types.timeframeMilliseconds[frame]);
    assert.equal(candles.at(-1).high, 101);
    assert.equal(onTimeframeChange, undefined, 'an existing report cannot relabel its bars');
  }
});

test('coach links to a separate tutorial or the local journal without sharing details', async () => {
  const start = screen();
  await start.press('Guided first trade');
  assert.equal(start.calls[0].route, '/walkthrough');
  const returning = screen({ language: 'am', history: [{ journal: { note: 'private' } }] });
  await returning.press('የግብይት አሰልጣኝና ሳምንታዊ ግምገማ');
  assert.deepEqual(JSON.parse(JSON.stringify(returning.calls)), [{ route: { pathname: '/portfolio', params: { section: 'journal' } } }]);
});

test('a queued photo review cannot reuse consent after editing, declining, returning or sending', async () => {
  const app = screen({ signedIn: true, coachStatus: freeProvider });
  await app.flush();
  await app.press('Choose chart image');
  await app.press('Photos');
  const label = 'Request connected photo review';
  app.consent();
  const previous = app.queued(label);
  app.consent();
  previous();
  app.consent();
  previous();
  const beforeEdit = app.queued(label);
  app.changeNotes('updated');
  app.changeNotes('');
  app.consent();
  beforeEdit();
  const beforeGuide = app.queued(label);
  await app.press('Guided first trade');
  beforeGuide();
  await app.flush();
  assert.equal(app.calls.filter(c => c.connectedReview).length, 0);
  app.consent();
  const send = app.queued(label);
  send();
  await app.flush();
  send();
  await app.flush();
  assert.equal(app.calls.filter(c => c.connectedReview).length, 1);
});
