const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { webcrypto } = require('node:crypto');

const authUrl = 'https://auth.example.test/neondb/auth';
const user = { id: '12345678-1234-1234-1234-123456789012', email: 'member@example.test', emailVerified: true };
const opaqueProof = 'OPAQUE_SESSION_PLACEHOLDER';
const jwt = 'e30.eyJleHAiOjQxMDI0NDQ4MDB9.c2lnbmF0dXJl';

function load(file, imports = {}, env = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, {
    module, exports: module.exports, Promise, URL, Headers, crypto: webcrypto,
    setTimeout, clearTimeout, process: { env: { EXPO_PUBLIC_NEON_AUTH_URL: authUrl, ...env } },
    require(name) {
      assert.ok(Object.hasOwn(imports, name), `Unexpected import ${name}`);
      return imports[name];
    },
  }, { filename: file });
  return module.exports;
}

async function exerciseSdk(platform, includeJwtHeader, run, authRequest, browser) {
  const originalFetch = globalThis.fetch;
  const requests = [];
  const storage = new Map();
  // The real installed SDK uses the host realm's fetch. Every possible call is
  // replaced before importing it; no request can reach an actual Auth service.
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    assert.equal(url.origin, new URL(authUrl).origin);
    if (authRequest && options?.method === 'POST') return authRequest(url.pathname, JSON.parse(options.body));
    assert.ok([`${new URL(authUrl).pathname}/get-session`, `${new URL(authUrl).pathname}/token`].includes(url.pathname));
    requests.push({ path: url.pathname, verifier: url.searchParams.get('neon_auth_session_verifier'), headers: new Headers(options?.headers) });
    if (url.pathname.endsWith('/token')) return Response.json({ token: jwt });
    return Response.json({ user, session: { token: opaqueProof } }, { headers: {
      ...(includeJwtHeader ? { 'set-auth-jwt': jwt } : {}),
      'set-cookie': '__Secure-neon-auth.session_token=RENEWED_COOKIE_PLACEHOLDER; Max-Age=3600; Secure; HttpOnly',
    } });
  };
  try {
    const sdk = await import('@neon/auth');
    const adapters = await import('@neon/auth/vanilla/adapters');
    const cookies = load('src/lib/neonCookies.ts');
    const env = browser ? { EXPO_PUBLIC_GOOGLE_AUTH_ENABLED: '1', EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL: 'https://app.example.test/native-auth.html' } : {};
    const native = {
      './neonCookies': cookies,
      './startupTasks': load('src/lib/startupTasks.ts'),
      './secureStorage': { loadSecureStore: async () => ({
        WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
        getItemAsync: async key => storage.get(key) ?? null,
        setItemAsync: async (key, value) => { storage.set(key, value); },
        deleteItemAsync: async key => { storage.delete(key); },
      }) },
      'expo-crypto': { randomUUID: webcrypto.randomUUID.bind(webcrypto), getRandomValues: webcrypto.getRandomValues.bind(webcrypto) },
    };
    const api = load('src/lib/neonAuth.ts', {
      'react-native-url-polyfill/auto': {},
      'react-native': { Platform: { OS: platform } },
      ...native,
      './accountProfile': load('src/lib/accountProfile.ts'),
      './nativeOAuth': browser ? load('src/lib/nativeOAuth.ts', { ...native, 'expo-web-browser': browser }, env)
        : { createNativeOAuthController: () => ({ restore: async () => {}, captureCookies: async () => {}, clear: async () => {} }) },
      '@neon/auth': sdk,
      '@neon/auth/vanilla/adapters': adapters,
    }, env);
    await run({ api, requests, storage, storageKey: cookies.neonCookieStorageKey(authUrl) });
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('Google uses the installed SDK and real native controller to cancel, retry and publish a verified session once', async () => {
  const states = [];
  const init = authUrl + '/sign-in/social/init?token=opaque';
  const request = (path, body) => {
    assert.equal(path, '/neondb/auth/sign-in/social');
    assert.equal(body.provider, 'google');
    assert.equal(body.disableRedirect, true);
    const relay = new URL(body.callbackURL);
    assert.equal(relay.origin + relay.pathname, 'https://app.example.test/native-auth.html');
    states.push(relay.searchParams.get('state'));
    return Response.json({ url: init, redirect: false }, { headers: {
      'set-cookie': '__Secure-neon-auth.session_challenge=CHALLENGE; Max-Age=600; Secure; HttpOnly',
    } });
  };
  const browser = { async openAuthSessionAsync(url, callback) {
    assert.equal(url, init);
    assert.equal(callback, 'pipwise://auth-callback');
    if (states.length === 1) return { type: 'cancel' };
    return { type: 'success', url: callback + '?state=' + states.at(-1) + '&neon_auth_session_verifier=one-use' };
  } };
  await exerciseSdk('android', true, async ({ api, storage, storageKey, requests }) => {
    const published = [];
    api.subscribeAuth(session => published.push(session));
    const google = () => api.signInWithGoogle('pipwise://auth-callback');
    assert.equal(await google(), 'cancelled');
    assert.equal(storage.size, 0);
    assert.deepEqual(published, []);
    assert.deepEqual(requests, []);
    assert.equal(await google(), 'signed-in');
    assert.equal(states.length, 2);
    assert.notEqual(states[0], states[1]);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].verifier, 'one-use');
    assert.equal(requests[0].headers.get('Cookie'), '__Secure-neon-auth.session_challenge=CHALLENGE');
    assert.equal(JSON.parse(storage.get(storageKey)).cookie.value, 'RENEWED_COOKIE_PLACEHOLDER');
    assert.equal(storage.size, 1, 'the pending browser attempt must have been erased');
    assert.deepEqual(published.map(session => session.user.id), [user.id]);
  }, request, browser);
});

for (const platform of ['web', 'android']) {
  test(platform + ' accepts the installed SDK signup response and waits for a single managed code', async () => {
    let registrations = 0;
    await exerciseSdk(platform, false, async ({ api, requests }) => {
      const published = [];
      api.subscribeAuth(session => published.push(session));
      assert.equal(await api.signUp(' ' + user.email + ' ', 'example-password', 'Sample Learner'), null);
      await assert.rejects(api.resendVerification(user.email), error => error.code === 'VERIFICATION_RATE_LIMITED');
      assert.equal(registrations, 1);
      assert.deepEqual(requests, []);
      assert.deepEqual(published, []);
    }, (path, body) => {
      registrations++;
      assert.equal(path, '/neondb/auth/sign-up/email');
      assert.equal(body.email, user.email);
      return Response.json({ user: { ...user, emailVerified: false, name: 'Sample Learner' }, token: null });
    });
  });

  test(platform + ' resumes email verification when the installed SDK rejects an unverified sign-in', async () => {
    await exerciseSdk(platform, false, async ({ api, requests, storage }) => {
      const published = [];
      api.subscribeAuth(session => published.push(session));
      await assert.rejects(api.signIn(user.email, 'example-password'), error =>
        error instanceof api.AccountAccessError && error.code === 'EMAIL_NOT_VERIFIED');
      assert.deepEqual(requests, [], 'unverified login must not fetch a session');
      assert.deepEqual(published, []);
      assert.equal(storage.size, 0);
    }, path => {
      assert.equal(path, '/neondb/auth/sign-in/email');
      return Response.json({ code: 'EMAIL_NOT_VERIFIED', message: 'Email verification required' }, { status: 403 });
    });
  });

  test(platform + ' keeps the installed SDK wrong-password error separate from verification', async () => {
    await exerciseSdk(platform, false, async ({ api, requests }) => {
      await assert.rejects(api.signIn(user.email, 'wrong-password'), error =>
        error.code === 'invalid_credentials' && error.error?.code === 'INVALID_EMAIL_OR_PASSWORD');
      assert.deepEqual(requests, []);
    }, path => {
      assert.equal(path, '/neondb/auth/sign-in/email');
      return Response.json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, { status: 401 });
    });
  });
}

test('the installed SDK uses the native sign-in cookie for the first session read and removes it on sign-out', async () => {
  const calls = [];
  await exerciseSdk('android', true, async ({ api, requests, storage, storageKey }) => {
    const session = await api.signIn(user.email, 'example-password');
    assert.equal(session.user.id, user.id);
    assert.equal(requests[0].headers.get('Cookie'), '__Secure-neon-auth.session_token=INITIAL_COOKIE_PLACEHOLDER');
    assert.equal(JSON.parse(storage.get(storageKey)).cookie.value, 'RENEWED_COOKIE_PLACEHOLDER');
    await api.signOut();
    assert.equal(storage.has(storageKey), false);
    assert.equal(await api.getAuthSession({ restoring: true }), null);
  }, (path, body) => {
    calls.push(path);
    if (path.endsWith('/sign-out')) return Response.json({ success: true });
    assert.equal(body.email, user.email);
    return Response.json({ user, token: opaqueProof }, { headers: {
      'set-cookie': '__Secure-neon-auth.session_token=INITIAL_COOKIE_PLACEHOLDER; Max-Age=3600; Secure; HttpOnly',
    } });
  });
  assert.deepEqual(calls, ['/neondb/auth/sign-in/email', '/neondb/auth/sign-out']);
});

test('installed SDK uses current email OTP endpoints and keeps code and link resets separate', async () => {
  const calls = [];
  const password = 'example-password';
  await exerciseSdk('android', false, async ({ api }) => {
    await api.requestPasswordReset(user.email);
    await api.resetPassword(' 123456 ', password, user.email);
    await api.resetPassword('reset-link-token', password);
  }, (path, body) => {
    calls.push({ path, body });
    return Response.json({ success: true, status: true });
  });
  assert.deepEqual(calls, [
    { path: '/neondb/auth/email-otp/request-password-reset', body: { email: user.email } },
    { path: '/neondb/auth/email-otp/reset-password', body: { email: user.email, otp: '123456', password } },
    { path: '/neondb/auth/reset-password', body: { token: 'reset-link-token', newPassword: password } },
  ]);
});

test('installed SDK JWT substitution preserves opaque backend proof and native cookie renewal', async () => {
  for (const platform of ['web', 'android']) {
    await exerciseSdk(platform, true, async ({ api, requests, storage, storageKey }) => {
      const credentials = await api.getBackendCredentials(user.id);
      assert.deepEqual(JSON.parse(JSON.stringify(credentials)), { accountId: user.id, sessionToken: opaqueProof, token: jwt });
      assert.equal(requests.length, 1, 'Use the JWT from the same response instead of a second cached token request');
      assert.equal(requests[0].path, '/neondb/auth/get-session');
      if (platform === 'android') {
        assert.equal(JSON.parse(storage.get(storageKey)).cookie.value, 'RENEWED_COOKIE_PLACEHOLDER');
        assert.equal(requests[0].headers.get('origin'), new URL(authUrl).origin);
      }
      const profile = await api.getAuthSession();
      assert.equal(profile.user.id, user.id);
      assert.ok(!JSON.stringify(profile).includes(opaqueProof));
      assert.ok(!JSON.stringify(profile).includes(jwt));
    });
  }
});

test('missing JWT response header forces the real SDK token endpoint past its shared session cache', async () => {
  for (const platform of ['web', 'android']) {
    await exerciseSdk(platform, false, async ({ api, requests }) => {
      const credentials = await api.getBackendCredentials(user.id);
      assert.deepEqual(JSON.parse(JSON.stringify(credentials)), { accountId: user.id, sessionToken: opaqueProof, token: jwt });
      assert.deepEqual(requests.map(request => request.path), ['/neondb/auth/get-session', '/neondb/auth/token']);
    });
  }
});
