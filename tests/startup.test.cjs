const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const path = require('node:path');

function load(file) {
  const moduleOutput = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, {
    module: moduleOutput, exports: moduleOutput.exports,
    require: name => {
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), `${name}.ts`));
      throw new Error(`Unexpected import ${name}`);
    },
  });
  return moduleOutput.exports;
}
const { startupRedirect } = load('src/lib/startup.ts');
const { hasCompleteOnboardingAnswers, onboardingStartStep, onboardingQuestions } = load('src/lib/onboarding.ts');
const completeAnswers = {
  experience: 'Know the basics',
  markets: ['Forex', 'Gold and Silver'],
  goal: 'Practice trading',
};

function redirectWithAnswers(preferences, overrides = {}) {
  return startupRedirect({
    onboarded: true,
    disclaimerAccepted: true,
    answersComplete: hasCompleteOnboardingAnswers(preferences),
    authenticated: true,
    top: undefined,
    ...overrides,
  });
}

test('first-time users must finish onboarding even when opening a tab directly', () => {
  for (const top of [undefined, '(tabs)', 'auth', 'settings']) {
    for (const answersComplete of [false, true]) {
      assert.equal(startupRedirect({ onboarded: false, answersComplete, authenticated: false, top }), '/onboarding');
      assert.equal(startupRedirect({ onboarded: false, answersComplete, authenticated: true, top }), '/onboarding');
    }
  }
  assert.equal(startupRedirect({ onboarded: false, answersComplete: false, authenticated: false, top: 'onboarding' }), null);
});

test('new installs show the trading disclaimer once after setup, with a route to free practice', () => {
  assert.doesNotMatch(fs.readFileSync('src/app/onboarding.tsx', 'utf8'), /acceptDisclaimer/);
  for (const authenticated of [false, true]) {
    for (const top of ['onboarding', 'auth', '(tabs)', 'settings']) {
      assert.equal(redirectWithAnswers(completeAnswers, { top, authenticated, disclaimerAccepted: false }), '/disclaimer');
    }
    for (const top of ['disclaimer', 'auth-callback', 'reset-password', 'privacy-policy', 'delete-account']) {
      assert.equal(redirectWithAnswers(completeAnswers, { top, authenticated, disclaimerAccepted: false }), null);
    }
    assert.equal(redirectWithAnswers(completeAnswers, { top: 'auth', authenticated }), authenticated ? '/practice' : null);
  }
});

test('acknowledgement is saved on the disclaimer screen before navigation and only once', async () => {
  const { local } = require('./support/local.cjs');
  for (const account of ['guest', 'signed in', 'demo']) {
    const calls = [];
    let fail = true;
    const session = {
      demo: account === 'demo', session: account === 'signed in' ? { user: { id: 'a' } } : null,
      disclaimerAccepted: false,
      async acceptDisclaimer() {
        calls.push('accept');
        if (fail) throw new Error('Storage offline');
        session.disclaimerAccepted = true;
      },
    };
    const react = { createElement: (type, props, ...children) => ({ type, props, children }), useState: value => [value, () => {}], useRef: current => ({ current }) };
    react.default = react;
    const { default: Disclaimer } = local({
      react, 'expo-router': { router: { replace: route => calls.push(route) } },
      '../lib/session': { useSession: () => session },
      '../lib/workspace': { useWorkspace: () => ({ t: value => value }) },
      '../components/design': { AppButton: 'AppButton', Label: 'Label' },
      '../components/LegalPage': { LegalPage: 'LegalPage', LegalSection: 'LegalSection', LegalText: 'LegalText' },
    })('src/app/disclaimer');
    const button = () => Disclaimer().children.find(child => child.type === 'AppButton').props;
    assert.equal(button().label, 'I understand · Continue');
    assert.deepEqual(calls, []);
    await button().onPress();
    assert.deepEqual(calls, ['accept']);
    fail = false;
    const current = button();
    await Promise.all([current.onPress(), current.onPress()]);
    const next = account === 'guest' ? '/auth' : '/practice';
    assert.deepEqual(calls, ['accept', 'accept', next]);
    assert.equal(button().label, 'Continue');
    await button().onPress();
    assert.deepEqual(calls, ['accept', 'accept', next, next]);
  }
});

test('a legacy completion flag cannot hide any unanswered question', () => {
  const incompleteAnswers = [
    { experience: '', markets: [], goal: '' },
    { ...completeAnswers, experience: '' },
    { ...completeAnswers, markets: [] },
    { ...completeAnswers, goal: '' },
  ];
  for (const preferences of incompleteAnswers) {
    for (const top of [undefined, '(tabs)', 'auth', 'settings']) {
      assert.equal(redirectWithAnswers(preferences, { top }), '/onboarding');
      assert.equal(redirectWithAnswers(preferences, { top, authenticated: false }), '/onboarding');
    }
    assert.equal(redirectWithAnswers(preferences, { top: 'onboarding' }), null);
  }
});

test('all supported answer values count as complete and require at least one valid market', () => {
  assert.equal(onboardingQuestions.length, 3);
  for (const experience of onboardingQuestions[0].options) {
    for (const market of onboardingQuestions[1].options) {
      for (const goal of onboardingQuestions[2].options) {
        assert.equal(hasCompleteOnboardingAnswers({ experience: experience.value, markets: [market.value], goal: goal.value }), true);
      }
    }
  }
  assert.equal(hasCompleteOnboardingAnswers(completeAnswers), true);
  for (const preferences of [
    { ...completeAnswers, experience: ' ' },
    { ...completeAnswers, experience: 'Unknown experience' },
    { ...completeAnswers, markets: ['Unknown market'] },
    { ...completeAnswers, markets: ['Forex', 'Unknown market'] },
    { ...completeAnswers, markets: [''] },
    { ...completeAnswers, goal: ' ' },
    { ...completeAnswers, goal: 'Unknown goal' },
  ]) {
    assert.equal(hasCompleteOnboardingAnswers(preferences), false);
    assert.equal(redirectWithAnswers(preferences), '/onboarding');
  }
});

test('returning signed-out users with complete answers skip questions and reach authentication', () => {
  for (const top of [undefined, '(tabs)', 'onboarding']) {
    assert.equal(redirectWithAnswers(completeAnswers, { authenticated: false, top }), '/auth');
  }
  assert.equal(redirectWithAnswers(completeAnswers, { authenticated: false, top: 'auth' }), null);
});

test('returning signed-in or demo users with complete answers go straight to trading and retain valid deep links', () => {
  for (const top of [undefined, 'auth', 'onboarding']) {
    assert.equal(redirectWithAnswers(completeAnswers, { top }), '/practice');
  }
  for (const top of ['(tabs)', 'settings', 'portfolio']) {
    assert.equal(redirectWithAnswers(completeAnswers, { top }), null);
  }
});

test('the explicit questions entry opens question one without accepting arbitrary step values', () => {
  assert.equal(onboardingStartStep('questions'), 1);
  for (const start of [undefined, '', 'welcome', '2', '4', '5', '-1', 'Questions', [], ['questions'], ['questions', '4']]) {
    assert.equal(onboardingStartStep(start), 0);
  }
});

test('only explicit Settings reviews survive the completed setup redirect, after recovery, disclaimer and login', () => {
  const review = (start, extra) => redirectWithAnswers(completeAnswers, { top: 'onboarding', start, ...extra });
  for (const start of ['questions', 'language']) {
    assert.equal(review(start), null);
    assert.equal(review(start, { passwordRecovery: true }), '/reset-password');
    assert.equal(review(start, { disclaimerAccepted: false }), '/disclaimer');
    assert.equal(review(start, { authenticated: false }), '/auth');
    assert.equal(review(start, { top: 'auth' }), '/practice');
  }
  for (const start of [undefined, '3', 'Language', ['questions']]) assert.equal(review(start), '/practice');
});

test('cold confirmation and recovery links finish before onboarding and authentication redirects', () => {
  for (const top of ['auth-callback', 'reset-password']) {
    for (const onboarded of [false, true]) {
      for (const answersComplete of [false, true]) {
        for (const authenticated of [false, true]) {
          assert.equal(startupRedirect({ onboarded, answersComplete, authenticated, top }), null);
        }
      }
    }
  }
});

test('public privacy and deletion pages are never redirected to onboarding, login or password recovery', () => {
  for (const top of ['privacy-policy', 'delete-account']) {
    for (const authenticated of [false, true]) {
      assert.equal(startupRedirect({ onboarded: false, answersComplete: false, authenticated, passwordRecovery: true, top }), null);
    }
  }
});

test('recovery sessions reach the password form before ordinary app navigation', () => {
  for (const top of [undefined, '(tabs)', 'auth', 'onboarding', 'settings']) {
    for (const onboarded of [false, true]) {
      assert.equal(startupRedirect({ onboarded, answersComplete: onboarded, authenticated: true, passwordRecovery: true, top }), '/reset-password');
    }
    assert.equal(startupRedirect({ onboarded: true, answersComplete: true, disclaimerAccepted: true, authenticated: false, passwordRecovery: true, top }), top === 'auth' ? null : '/auth');
  }
});
