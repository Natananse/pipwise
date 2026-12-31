const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function load(file, imports) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, {
    module, exports: module.exports, Promise, Error, URL, process: { env: {} },
    require(name) {
      assert.ok(name in imports, `Unexpected import ${name}`);
      return imports[name];
    },
  }, { filename: file });
  return module.exports;
}

const native = {
  Platform: { OS: 'android' },
  StyleSheet: { create: value => value },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  ...Object.fromEntries(['ActivityIndicator', 'KeyboardAvoidingView', 'Pressable', 'ScrollView', 'TextInput', 'View'].map(name => [name, name])),
};
const market = load('src/lib/market.ts');
const simulator = load('src/lib/simulator.ts', { './market': market, './contracts': load('src/lib/contracts.ts') });
const profile = load('src/lib/accountProfile.ts', {});
const registration = load('src/lib/registrationDetails.ts', {});
const { AccountAccessError } = load('src/lib/neonAuth.ts', {
  'react-native-url-polyfill/auto': {},
  'react-native': native,
  './neonCookies': {},
  './startupTasks': {},
  './secureStorage': {},
  './accountProfile': profile,
});

function screen({ failureCode = 'EMAIL_NOT_VERIFIED', platform = 'android', socialEnabled = false, socialResult, authConfigured = true, staleVerification = false, deliveryFailure = false, loginOffline = false, wallet = simulator.initialWallet, storageScope = 'demo' } = {}) {
  const slots = [];
  let index = 0;
  let tree;
  let verified = false;
  let back, cleanup;
  const calls = [];
  const recovery = [];
  const detailWrites = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useCallback: action => action,
    useState(initial) {
      const position = index++;
      if (!(position in slots)) slots[position] = typeof initial === 'function' ? initial() : initial;
      return [slots[position], value => { slots[position] = typeof value === 'function' ? value(slots[position]) : value; }];
    },
    useRef(initial) {
      const position = index++;
      return slots[position] ||= { current: initial };
    },
  };
  react.default = react;
  const { default: Auth } = load('src/app/auth.tsx', {
    react,
    'react-native': { ...native, Platform: { OS: platform },
      BackHandler: { addEventListener(event, fn) {
        assert.equal(event, 'hardwareBackPress');
        back = fn;
        return { remove: () => { back = undefined; } };
      } },
    },
    'expo-router': { useFocusEffect(fn) { cleanup?.(); cleanup = fn(); }, router: { push: pathname => calls.push({ action: 'navigate', pathname }) } },
    '../components/ScreenSystemBars': { ScreenSystemBars: 'ScreenSystemBars' },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../components/AppLogo': { AppLogo: 'AppLogo' },
    '../components/RegistrationFields': { RegistrationFields: 'RegistrationFields' },
    '../components/design': { Icon: 'Icon', Label: 'Label', Sheet: 'Sheet' },
    '../components/LegalPage': { PrivacySections: 'PrivacySections' },
    '../lib/legal': load('src/lib/legal.ts', {}),
    '../lib/session': { useSession: () => ({ authConfigured, beginPasswordRecovery: input => recovery.push({ ...input }), startDemo: async () => { calls.push({ action: 'demo' }); } }) },
    '../lib/market': market, '../lib/simulator': simulator,
    '../lib/workspace': { useWorkspace: () => ({ wallet, storageScope, loaded: true, language: 'en', t: value => value }) },
    '../lib/languages': { languages: [{ code: 'en' }] },
    '../lib/theme': { fonts: { extraBold: 'test-font' }, ThemeSurface: 'ThemeSurface' },
    '../lib/responsiveLayout': load('src/lib/responsiveLayout.ts'),
    '../lib/authLinks': { authRedirectUri: () => 'pipwise://auth-callback' },
    '../lib/startupTasks': { withStartupTimeout: async task => task },
    '../lib/accountProfile': profile,
    '../lib/accountAccess': load('src/lib/accountAccess.ts', {}),
    '../lib/registrationDetails': registration,
    '../lib/accountDetails': { stageRegistrationDetails: async (email, details) => detailWrites.push({ email, details }), syncPendingRegistrationDetails: async () => {} },
    '../lib/neonAuth': {
      AccountAccessError,
      googleAuthEnabled: socialEnabled,
      appleAuthEnabled: socialEnabled,
      async signInWithGoogle(callbackURL) { calls.push({ action: 'google', callbackURL }); return socialResult?.(); },
      async signInWithApple(callbackURL) { calls.push({ action: 'apple', callbackURL }); return socialResult?.(); },
      async signIn(email, password) {
        calls.push({ action: 'signIn', email, password });
        if (!verified || staleVerification) throw new AccountAccessError({ code: failureCode, message: failureCode === 'EMAIL_NOT_VERIFIED' ? 'Email is not verified' : 'Invalid email or password' });
        if (loginOffline) throw new Error('Offline');
        return { user: { id: 'returning-user', email } };
      },
      async requestPasswordReset(email) { calls.push({ action: 'requestPasswordReset', email }); },
      async verifyEmail(email, otp) { calls.push({ action: 'verifyEmail', email, otp }); verified = true; },
      async resendVerification(email) { calls.push({ action: 'resendVerification', email }); if (deliveryFailure) throw new Error('The confirmation email could not be sent.'); },
      async signUp(email, password, name) { calls.push({ action: 'signUp', email, password, name }); return null; },
    },
  });
  const render = () => { index = 0; tree = Auth(); };
  function allNodes(value = tree) {
    if (Array.isArray(value)) return value.flatMap(item => allNodes(item));
    if (!value || typeof value !== 'object') return [];
    return [value, ...allNodes(value.props?.children)];
  }
  function find(label, role) {
    return allNodes().find(node => node.props?.accessibilityLabel === label && (!role || node.props.accessibilityRole === role));
  }
  function required(label, role) {
    const node = find(label, role);
    assert.ok(node, `${label} must be available`);
    return node;
  }
  render();
  return {
    calls, detailWrites, recovery, find, render,
    back() { const handled = back?.(); render(); return handled; },
    blur() { cleanup?.(); },
    details(countryCode, phoneNumber = '') { const field = allNodes().find(node => node.type === 'RegistrationFields'); assert.ok(field); field.props.onCountryChange(countryCode); field.props.onPhoneChange(phoneNumber); render(); },
    enter(label, value) { required(label).props.onChangeText(value); render(); },
    async press(label) { await required(label, 'button').props.onPress(); render(); },
    closePrivacy() { allNodes().find(node => node.type === 'Sheet').props.onClose(); render(); },
    tab(label) { required(label, 'tab').props.onPress(); render(); },
    text: () => JSON.stringify(tree),
  };
}

test('privacy is available before registration and viewing it keeps all entries local and intact', async () => {
  const fixture = screen();
  assert.ok(fixture.find('Privacy policy', 'button'));
  fixture.tab('Create account');
  fixture.enter('Full name', 'Test Learner');
  fixture.enter('Email address', 'test@example.test');
  fixture.enter('Password', 'placeholder-password');
  fixture.details('ET');
  assert.match(fixture.text(), /optional phone number/);
  await fixture.press('Privacy policy');
  assert.match(fixture.text(), /PrivacySections/);
  assert.ok(fixture.text().includes(load('src/lib/legal.ts', {}).legalDetails.effectiveDate));
  fixture.closePrivacy();
  assert.doesNotMatch(fixture.text(), /PrivacySections/);
  assert.equal(fixture.find('Email address').props.value, 'test@example.test');
  assert.equal(fixture.find('Password').props.value, 'placeholder-password');
  assert.deepEqual(fixture.calls, []);
  assert.deepEqual(fixture.detailWrites, []);
});

test('password recovery resumes an existing code after a restart without issuing a replacement', async () => {
  const email = 'member@example.test';
  const first = screen();
  first.enter('Email address', ` ${email} `);
  first.enter('Password', 'stale-password');
  await first.press('Forgot password?');
  await first.press('Reset password');
  const destination = { action: 'navigate', pathname: '/reset-password' };
  assert.deepEqual(first.calls, [{ action: 'requestPasswordReset', email }, destination]);
  assert.deepEqual(first.recovery, [{ email }]);
  assert.equal(first.find('Password').props.value, '');
  const restarted = screen();
  restarted.enter('Email address', email);
  await restarted.press('Forgot password?');
  await restarted.press('I have a recovery code');
  assert.deepEqual(restarted.calls, [destination]);
  assert.deepEqual(restarted.recovery, [{ email }]);
});

test('network failure after successful verification leaves sign-in editable and removes the consumed code', async () => {
  const fixture = screen({ loginOffline: true });
  fixture.tab('Create account');
  fixture.enter('Full name', 'New member');
  fixture.details('ET');
  fixture.enter('Email address', 'member@example.test');
  fixture.enter('Password', 'example-password');
  await fixture.press('Create account');
  fixture.enter('Email confirmation code', '123456');
  await fixture.press('Verify email');
  assert.equal(fixture.find('Email confirmation code'), undefined);
  assert.equal(fixture.find('Password').props.editable, true);
  assert.equal(fixture.find('Sign in', 'button').props.disabled, false);
  assert.match(fixture.text(), /Offline/);
});

test('a returning unverified user can resume email confirmation from a fresh sign-in screen', async () => {
  const fixture = screen();
  assert.equal(fixture.find('Email confirmation code'), undefined);
  fixture.enter('Email address', ' returning@example.test ');
  fixture.enter('Password', 'example-password');
  await fixture.press('Sign in');
  assert.deepEqual(fixture.calls, [{ action: 'signIn', email: 'returning@example.test', password: 'example-password' }]);
  assert.ok(fixture.find('Email confirmation code'));
  assert.ok(fixture.find('Verify email', 'button'));
  assert.ok(fixture.find('Resend confirmation email', 'button'));
  assert.match(fixture.text(), /Confirm your email to finish signing in/);

  await fixture.press('Resend confirmation email');
  assert.deepEqual(fixture.calls.at(-1), { action: 'resendVerification', email: 'returning@example.test' });
  fixture.enter('Email confirmation code', ' 123456 ');
  await fixture.press('Verify email');
  assert.deepEqual(fixture.calls.slice(-2), [
    { action: 'verifyEmail', email: 'returning@example.test', otp: '123456' },
    { action: 'signIn', email: 'returning@example.test', password: 'example-password' },
  ]);
  assert.equal(fixture.find('Email confirmation code'), undefined);
  assert.equal(fixture.find('Resend confirmation email', 'button'), undefined);
});

test('sign-up requires a name, stores normalized Unicode text, and keeps verification available', async () => {
  const fixture = screen();
  assert.equal(fixture.find('Full name'), undefined, 'sign-in must not require a profile name');
  fixture.tab('Create account');
  assert.equal(fixture.find('Full name').props.autoComplete, 'name');
  assert.equal(fixture.find('Full name').props.maxLength, 80);
  fixture.enter('Email address', ' new@example.test ');
  fixture.enter('Password', 'example-password');
  await fixture.press('Create account');
  assert.match(fixture.text(), /Enter your name/);
  assert.deepEqual(fixture.calls, [], 'missing name must not call the account API');
  fixture.enter('Full name', '  ናትናኤል\u00a0  ተስፋዬ  ');
  fixture.details('ET', '+251 912 345 678');
  await fixture.press('Create account');
  assert.deepEqual(fixture.calls, [{ action: 'signUp', email: 'new@example.test', password: 'example-password', name: 'ናትናኤል ተስፋዬ' }]);
  assert.equal(fixture.detailWrites[0].details.countryCode, 'ET');
  assert.equal(fixture.detailWrites[0].email, 'new@example.test');
  assert.equal(fixture.detailWrites[0].details.phoneNumber, '+251912345678');
  assert.ok(fixture.find('Email confirmation code'));
  assert.match(fixture.text(), /Check your email for a confirmation code/);
  await fixture.press('Back to sign in');
  assert.equal(fixture.find('Full name'), undefined);
  assert.equal(fixture.find('Email confirmation code'), undefined);
  assert.equal(fixture.find('Email address').props.value.trim(), 'new@example.test');
  assert.equal(fixture.find('Password').props.value, '');
  assert.equal(fixture.calls.length, 1);
});

test('sign-up rejects control characters without sending profile details to the account API', async () => {
  const fixture = screen();
  fixture.tab('Create account');
  fixture.enter('Email address', 'new@example.test');
  fixture.enter('Password', 'example-password');
  fixture.enter('Full name', 'Name\u0000Hidden');
  await fixture.press('Create account');
  assert.match(fixture.text(), /without line breaks or control characters/);
  assert.deepEqual(fixture.calls, []);
});

test('signup requires country and validates a supplied contact phone before creating any account', async () => {
  const fixture = screen();
  fixture.tab('Create account');
  fixture.enter('Full name', 'New member');
  fixture.enter('Email address', 'new@example.test');
  fixture.enter('Password', 'example-password');
  await fixture.press('Create account');
  assert.match(fixture.text(), /Choose your country or region/);
  assert.equal(fixture.calls.length, 0);
  fixture.details('ET', '+12025550123');
  await fixture.press('Create account');
  assert.match(fixture.text(), /\+251 calling code/);
  assert.equal(fixture.calls.length, 0);
  fixture.details('ET');
  await fixture.press('Create account');
  assert.equal(fixture.calls[0].action, 'signUp');
  assert.equal(fixture.detailWrites[0].details.phoneNumber, null);
});

test('signup points to spam and a failed manual resend keeps confirmation open without duplicate registration', async () => {
  const fixture = screen({ deliveryFailure: true });
  fixture.tab('Create account');
  fixture.enter('Full name', 'New member');
  fixture.enter('Email address', 'new@example.test');
  fixture.enter('Password', 'example-password');
  fixture.details('ET');
  await fixture.press('Create account');
  assert.ok(fixture.find('Email confirmation code'));
  assert.match(fixture.text(), /spam folder/);
  assert.equal(fixture.find('Create account', 'button'), undefined);
  assert.equal(fixture.find('Password'), undefined);
  assert.equal(fixture.find('Email address'), undefined);
  assert.match(fixture.text(), /new@example\.test/);
  fixture.enter('Email confirmation code', '123456');
  assert.equal(fixture.calls.filter(item => item.action === 'signUp').length, 1);
  await fixture.press('Resend confirmation email');
  assert.equal(fixture.calls.at(-1).action, 'resendVerification');
  assert.match(fixture.text(), /could not be sent/);
  assert.equal(fixture.find('Email confirmation code').props.value, '123456');
  assert.equal(fixture.find('Create account', 'button'), undefined);
  assert.equal(fixture.calls.filter(item => item.action === 'signUp').length, 1);
});

test('invalid credentials show their error without opening email verification controls', async () => {
  const fixture = screen({ failureCode: 'INVALID_EMAIL_OR_PASSWORD' });
  fixture.enter('Email address', 'returning@example.test');
  fixture.enter('Password', 'incorrect-password');
  await fixture.press('Sign in');
  assert.match(fixture.text(), /Invalid email or password/);
  assert.equal(fixture.find('Email confirmation code'), undefined);
  assert.equal(fixture.find('Verify email', 'button'), undefined);
  assert.equal(fixture.find('Resend confirmation email', 'button'), undefined);
  assert.equal(fixture.calls.length, 1);
});

test('a build with no auth service keeps demo usable without collecting credentials', async () => {
  const h = screen({ authConfigured: false, socialEnabled: true });
  assert.match(h.text(), /sign-in is unavailable/);
  assert.doesNotMatch(h.text(), /Email address|Password|Create account|Continue with Google|Try the demo or sign in/);
  await h.press('Practice with $10,000 virtual funds');
  assert.deepEqual(h.calls, [{ action: 'demo' }]);
});

test('a verification response followed by stale account status cannot demand the consumed code again', async () => {
  const h = screen({ staleVerification: true });
  h.enter('Email address', 'sample@example.test');
  h.enter('Password', 'password-example');
  await h.press('Sign in');
  h.enter('Email confirmation code', '001234');
  await h.press('Verify email');
  assert.equal(h.find('Email confirmation code'), undefined);
  assert.equal(h.find('Password').props.value, '');
  assert.match(h.text(), /sign in again with your email/);
  assert.deepEqual(h.calls.map(c => c.action), ['signIn', 'verifyEmail', 'signIn']);
});

test('closing a native provider restores the form with the password masked and permits a retry', async () => {
  for (const provider of ['Google', 'Apple']) {
    const h = screen({ platform: 'ios', socialEnabled: true, socialResult: () => 'cancelled' });
    h.enter('Email address', 'a@example.test');
    h.enter('Password', 'sample-password');
    await h.press('Show password');
    await h.press('Other sign-in options');
    const label = 'Continue with ' + provider;
    const open = h.find(label, 'button').props.onPress;
    await Promise.all([open(), open()]);
    h.render();
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].callbackURL, 'pipwise://auth-callback');
    assert.match(h.text(), /Sign-in cancelled/);
    assert.equal(h.find('Password').props.secureTextEntry, true);
    assert.equal(h.find('Email address').props.value, 'a@example.test');
    assert.equal(h.find(label).props.disabled, false);
    await h.press(label);
    assert.equal(h.calls.length, 2);
  }
});

test('Google failures do not expose callback details or trigger an unrelated email verification flow', async () => {
  const secret = 'https://auth.example.test?neon_auth_session_verifier=private';
  for (const failure of [new Error(secret), new AccountAccessError({ code: 'EMAIL_NOT_VERIFIED', message: secret })]) {
    const h = screen({ socialEnabled: true, socialResult: () => { throw failure; } });
    await h.press('Other sign-in options');
    await h.press('Continue with Google');
    assert.equal(h.find('Email confirmation code'), undefined);
    assert.equal(h.find('Sign in', 'button').props.disabled, false);
    assert.match(h.text(), /Browser sign-in could not finish/);
    assert.doesNotMatch(h.text(), /neon_auth_session_verifier|auth\.example/);
    assert.deepEqual(h.calls.map(c => c.action), ['google']);
  }
});

test('email errors preserve useful guidance while hiding service details and callback URLs', () => {
  const { accountErrorMessage } = load('src/lib/accountAccess.ts', {});
  const message = 'https://auth.example.test?neon_auth_session_verifier=private';
  for (const cause of [new Error(message), new AccountAccessError({ message: 'internal SMTP details' }),
    Object.assign(new Error('internal provider error'), { error: { code: 'UNEXPECTED' } })])
    assert.equal(accountErrorMessage(cause, 'Try again'), 'Try again');
  const cooldown = 'Please wait 17 seconds before requesting another confirmation code. Check your inbox and spam folder for the last code.';
  assert.equal(accountErrorMessage(new AccountAccessError({ code: 'VERIFICATION_RATE_LIMITED', message: cooldown }), 'fallback'), cooldown);
});

test('revealing mobile sign-in options never launches a provider and makes the browser handoff explicit', async () => {
  const android = screen({ socialEnabled: true });
  assert.equal(android.find('Continue with Google', 'button'), undefined);
  assert.equal(android.find('Other sign-in options', 'button').props.accessibilityState.expanded, false);
  await android.press('Other sign-in options');
  assert.deepEqual(android.calls, []);
  assert.equal(android.find('Other sign-in options', 'button').props.accessibilityState.expanded, true);
  assert.match(android.find('Continue with Google', 'button').props.accessibilityHint, /browser tab/);
  await android.press('Continue with Google');
  assert.equal(android.calls[0].action, 'google');
  assert.equal(android.find('Continue with Apple', 'button'), undefined);
  await android.press('Other sign-in options');
  assert.equal(android.find('Continue with Google', 'button'), undefined);
  const ios = screen({ platform: 'ios', socialEnabled: true });
  await ios.press('Other sign-in options');
  await ios.press('Continue with Google');
  await ios.press('Continue with Apple');
  assert.deepEqual(ios.calls.map(call => call.action), ['google', 'apple']);
  const web = screen({ platform: 'web', socialEnabled: true });
  assert.equal(web.find('Other sign-in options', 'button'), undefined);
  await web.press('Continue with Google');
  assert.equal(web.calls[0].action, 'google');
  const disabled = screen();
  assert.equal(disabled.find('Other sign-in options', 'button'), undefined);
  assert.equal(disabled.find('Continue with Google', 'button'), undefined);
  assert.equal(disabled.find('Continue with Apple', 'button'), undefined);
});

test('email sign-in, resend and verification stay in the app even with social sign-in enabled', async () => {
  const fixture = screen({ socialEnabled: true });
  await fixture.press('Other sign-in options');
  fixture.enter('Email address', 'learner@example.test');
  fixture.enter('Password', 'example-password');
  await fixture.press('Sign in');
  assert.equal(fixture.find('Continue with Google', 'button'), undefined);
  assert.equal(fixture.find('Other sign-in options', 'button'), undefined);
  assert.equal(fixture.find('Sign in', 'button'), undefined);
  fixture.enter('Email confirmation code', '111111');
  await fixture.press('Resend confirmation email');
  assert.equal(fixture.find('Email confirmation code').props.value, '');
  fixture.enter('Email confirmation code', '222222');
  await fixture.press('Verify email');
  assert.deepEqual(fixture.calls.map(call => call.action), ['signIn', 'resendVerification', 'verifyEmail', 'signIn']);
  assert.equal(fixture.calls[2].otp, '222222');
  assert.equal(fixture.calls[3].password, 'example-password');
});

test('switching forms keeps the email, clears the old password and closes browser-backed options', async () => {
  const fixture = screen({ socialEnabled: true });
  await fixture.press('Other sign-in options');
  fixture.enter('Email address', 'learner@example.test');
  fixture.enter('Password', 'example-password');
  await fixture.press('Show password');
  fixture.tab('Create account');
  assert.equal(fixture.find('Email address').props.value, 'learner@example.test');
  assert.equal(fixture.find('Password').props.value, '');
  assert.equal(fixture.find('Password').props.secureTextEntry, true);
  assert.equal(fixture.find('Continue with Google', 'button'), undefined);
  assert.deepEqual(fixture.calls, []);
});

test('demo entry above the sign-in form shows actual funds and never exposes an authenticated wallet', async () => {
  const fixture = screen();
  const label = 'Practice with $10,000 virtual funds';
  assert.ok(fixture.text().indexOf(label) < fixture.text().indexOf('Email address'));
  await fixture.press(label);
  assert.deepEqual(fixture.calls, [{ action: 'demo' }]);
  const wallet = simulator.openOrder({ ...simulator.initialWallet, cash: 5000 }, { ...market.assets[0], price: 1.1 }, 'buy', 1000);
  const returning = screen({ wallet });
  assert.match(returning.text(), /Resume practice · \$4,999\.78 virtual balance/);
  assert.match(returning.text(), /\$3,899\.78/);
  assert.match(returning.text(), /No withdrawals/);
  assert.doesNotMatch(screen({ wallet, storageScope: 'user-a' }).text(), /Resume practice|4,999\.78/);
});

test('Android back collapses optional providers before leaving a form, and clears private entries', async () => {
  const fixture = screen({ socialEnabled: true });
  assert.equal(fixture.back(), false);
  fixture.tab('Create account');
  fixture.enter('Password', 'unsaved-password');
  await fixture.press('Other sign-in options');
  assert.equal(fixture.back(), true);
  assert.equal(fixture.find('Continue with Google'), undefined);
  assert.equal(fixture.find('Password').props.value, 'unsaved-password');
  assert.equal(fixture.back(), true);
  assert.equal(fixture.find('Password').props.value, '');
  assert.equal(fixture.back(), false);
  await fixture.press('Forgot password?');
  assert.equal(fixture.back(), true);
  assert.ok(fixture.find('Sign in', 'button'));
  assert.deepEqual(fixture.calls, []);
  fixture.blur();
  assert.equal(fixture.back(), undefined);
  assert.equal(screen({ platform: 'ios' }).back(), undefined);
});

test('a pasted, grouped email code retains a leading zero, rejects extra digits and submits only once', async () => {
  for (const platform of ['android', 'ios']) {
    const fixture = screen({ platform });
    fixture.enter('Email address', 'a@example.test');
    fixture.enter('Password', 'sample-password');
    await fixture.press('Sign in');
    const code = 'Email confirmation code';
    assert.equal(fixture.find(code).props.autoComplete, platform === 'android' ? 'email-otp' : 'one-time-code');
    for (const invalid of ['0123456', '01234', '012z345']) {
      fixture.enter(code, invalid);
      await fixture.press('Verify email');
      assert.match(fixture.text(), /six-digit code/);
      assert.equal(fixture.calls.length, 1);
    }
    fixture.enter(code, ' ٠۱۲-\u200b٣٤٥ ');
    assert.equal(fixture.find(code).props.value, '012345');
    const verify = fixture.find('Verify email', 'button').props.onPress;
    await Promise.all([verify(), verify()]);
    assert.deepEqual(fixture.calls.map(call => call.action), ['signIn', 'verifyEmail', 'signIn']);
    assert.equal(fixture.calls[1].otp, '012345');
  }
});

test('invalid email domains stay on device and provider failures retain actionable messages', async () => {
  const fixture = screen();
  fixture.enter('Password', 'sample-password');
  for (const email of ['a@b..test', 'a@.example.test', 'a@domain.', 'a'.repeat(250) + '@a.test']) {
    fixture.enter('Email address', email);
    await fixture.press('Sign in');
    assert.match(fixture.text(), /Enter a valid email/);
  }
  assert.deepEqual(fixture.calls, []);
  const { accountErrorMessage } = load('src/lib/accountAccess.ts', {});
  assert.match(accountErrorMessage({ error: { code: 'OTP_EXPIRED' } }, 'fallback'), /latest code/);
  assert.match(accountErrorMessage(new Error('Network request failed'), 'fallback'), /Check your connection/);
});

test('leaving sign-up clears private details while preserving the email for sign-in', async () => {
  const fixture = screen();
  fixture.tab('Create account');
  fixture.enter('Full name', 'Example Person');
  fixture.enter('Email address', 'example@example.test');
  fixture.details('ET', '+251 912 345 678');
  fixture.back();
  fixture.tab('Create account');
  assert.equal(fixture.find('Full name').props.value, '');
  assert.equal(fixture.find('Email address').props.value, 'example@example.test');
  assert.doesNotMatch(fixture.text(), /912 345 678/);
});

test('only the chosen demo, email, provider or code action shows progress while all submissions are locked', async () => {
  const demo = 'Practice with $10,000 virtual funds';
  const verify = 'Verify email', resend = 'Resend confirmation email';
  const entry = [demo, 'Sign in', 'Continue with Google', 'Continue with Apple'];
  for (const label of [...entry, verify, resend]) {
    const apple = label === 'Continue with Apple';
    const h = screen({ platform: apple ? 'ios' : 'android', socialEnabled: true });
    await h.press('Other sign-in options');
    h.enter('Email address', 'sample@example.test');
    h.enter('Password', 'sample-password');
    if (!entry.includes(label)) {
      await h.press('Sign in');
      h.enter('Email confirmation code', '012345');
    }
    const start = h.find(label, 'button').props.onPress;
    const request = start();
    h.render();
    const choices = apple ? entry : entry.slice(0, 3);
    for (const key of entry.includes(label) ? choices : [verify, resend]) {
      const option = h.find(key, 'button');
      assert.equal(option.props.disabled, true);
      assert.equal(option.props.accessibilityState.busy, key === label);
      assert.equal(JSON.stringify(option).includes('ActivityIndicator'), key === label);
    }
    assert.equal(h.back(), apple ? undefined : true);
    await request;
  }
});
