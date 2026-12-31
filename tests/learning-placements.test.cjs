const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const tick = () => new Promise(resolve => setImmediate(resolve));

// A minimal effect runner for mounting the actual ad components with a
// local learner record and fake SDK. No network, platform modules or ads.
function harness(ads, record) {
  let cursor = 0;
  const cells = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, ...props, children }),
    useState(value) {
      const i = cursor++;
      if (!(i in cells)) cells[i] = value;
      return [cells[i], next => { cells[i] = next; }];
    },
    useRef(value) { return react.useState({ current: value })[0]; },
    useEffect(effect, deps) {
      const i = cursor++;
      const old = cells[i];
      if (old && deps.every((dep, index) => dep === old.deps[index])) return;
      old?.cleanup?.();
      cells[i] = { deps, cleanup: effect() };
    },
  };
  const load = local({
    react: { default: react, ...react },
    'react-native': { Text: 'Text', Image: 'Image', View: 'View' },
    '../components/design': { AppButton: 'AppButton', Label: 'Label' },
    '../components/reference': { useReferenceColors: () => ({}), ReferenceCard: 'Card' },
    './learningAds': ads,
    '../lib/learnerRecords': { useLearnerRecord: () => record },
  }, { AbortController });
  return {
    render(fn, props) { cursor = 0; return fn(props); },
    unmount() { cells.forEach(cell => cell?.cleanup?.()); },
    ...load('src/ads/LessonBonus'),
    ...load('src/ads/CompletedChapters'),
  };
}

test('first Learn session stays ad-free after focus changes, grants persist once in the active learner record', () => {
  const writes = [];
  const record = {
    ready: true, error: '', value: { firstVisit: 0, earned: false },
    update(fn) {
      const next = fn(record.value);
      if (next !== record.value) writes.push(next);
      record.value = next;
    },
  };
  const h = harness({ supportsLearningAds: true }, record);
  const render = focused => h.render(h.useLearningBonus, focused);
  assert.equal(render(false).eligible, false);
  assert.equal(writes.length, 0);
  assert.equal(render(true).eligible, false);
  assert.equal(render(false).eligible, false);
  assert.equal(render(true).eligible, false);
  assert.equal(writes.length, 1);
  record.value = { firstVisit: 1, earned: false };
  const bonus = render(true);
  assert.equal(bonus.eligible, true);
  bonus.grant();
  bonus.grant();
  assert.equal(render(true).earned, true);
  assert.equal(writes.length, 2);
  record.error = 'offline';
  assert.equal(render(true).eligible, false);
});

test('one native ad follows two completed chapters, never refreshes on tab switches and is released on privacy changes', async () => {
  let calls = 0;
  let destroyed = 0;
  let invalidate;
  const h = harness({
    onPrivacyChange(fn) { invalidate = fn; return () => {}; },
    async loadLearnAd() {
      calls++;
      return {
        sdk: { NativeAdView: 'NativeAdView', NativeAsset: 'NativeAsset', NativeMediaView: 'Media', NativeAssetType: {} },
        ad: { headline: 'Test', destroy: () => destroyed++ },
      };
    },
  });
  const render = (active, titles = ['First', 'Second']) => h.render(h.CompletedChapters, { active, titles, am: false });
  assert.equal(render(false), null);
  assert.equal(render(true, ['First']), null);
  await tick();
  assert.equal(calls, 0);
  assert.equal(render(true), null);
  await tick();
  const tree = render(true);
  assert.equal(tree.children[1].type, 'NativeAdView');
  assert.equal(tree.children[1].children[0].children[0].children[0], 'Ad');
  assert.equal(render(false), null);
  assert.equal(render(true).children[1].nativeAd, tree.children[1].nativeAd);
  await tick();
  assert.equal(calls, 1);
  invalidate();
  assert.equal(render(true), null);
  h.unmount();
  assert.equal(destroyed, 1);
});

test('decline invalidates queued taps and cancels pending rewarded requests', async () => {
  for (const started of [false, true]) {
    const waiting = Promise.withResolvers();
    let signal;
    let dismissed = 0;
    const h = harness({ showBonusAd: (_, owner) => { signal = owner; return waiting.promise; } });
    const card = h.render(h.LessonBonus, {
      am: false, bonus: { eligible: true, earned: false, grant: () => assert.fail('declined') },
      dismiss: () => dismissed++,
    });
    const [watch, decline] = card.children[1].children[2].children.map(view => view.children[0]);
    assert.equal(watch.variant, decline.variant);
    const pending = started ? watch.onPress() : null;
    decline.onPress();
    await watch.onPress();
    assert.equal(dismissed, 1);
    assert.equal(signal?.aborted, started ? true : undefined);
    waiting.resolve('closed');
    await pending;
    h.unmount();
  }
});
