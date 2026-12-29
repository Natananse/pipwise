const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { local } = require('./support/local.cjs');
const owner = randomUUID();
class HttpError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const load = local({
  './authenticate': { HttpError, authenticate: async () => { throw new HttpError(401, 'UNAUTHORIZED', 'Sign in.'); } },
  './database': { runtimeDatabase: () => { throw Error('No live database'); } },
}, { Response, process: { env: {} }, TextDecoder });
const { progressBackupApi } = load('src/server/progressBackupApi');
const { maxSnapshotBytes, snapshotOf } = load('src/lib/progressSync');
const { initialWallet } = load('src/lib/simulator');
const sample = snapshotOf({ completed: [], favorites: [], bookmarks: [], wallet: initialWallet });
const send = (method, data, deps, type = 'application/json') =>
  progressBackupApi(new Request('https://example.test/api/progress-backup?accountId=other', {
    method, headers: { 'Content-Type': type }, body: data === undefined ? undefined : typeof data === 'string' ? data : JSON.stringify(data),
  }), deps);

function server() {
  const calls = [];
  const deps = { enabled: true, authenticate: async () => ({ id: owner }), execute: async (user, action) => {
    calls.push([user, action]);
    const existing = deps.row;
    if (action.method === 'GET') return existing;
    if ((existing?.revision ?? null) !== action.expected) return undefined;
    if (action.method === 'DELETE') { deps.row = undefined; return existing; }
    return deps.row = { revision: randomUUID(), updated_at: new Date().toISOString(), payload: action.data };
  } };
  return { deps, calls };
}
test('sync is gated and unauthorized requests never reach the database', async () => {
  const { deps, calls } = server();
  assert.equal((await send('GET', undefined, { ...deps, enabled: false })).status, 503);
  const res = await send('GET', undefined, { ...deps, authenticate: undefined });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.equal(res.headers.get('www-authenticate'), 'Bearer');
  assert.deepEqual(calls, []);
});

test('create, download, stale write, update and explicit deletion all use the verified owner', async () => {
  const { deps, calls } = server();
  const request = (method, body) => send(method, body, deps);
  assert.deepEqual(await (await request('GET')).json(), { backup: null });
  const first = (await (await request('PUT', { expected: null, data: sample })).json()).backup;
  assert.ok(first.revision);
  assert.equal(first.data, undefined);
  assert.equal((await request('PUT', { expected: null, data: sample })).status, 409);
  const fetched = (await (await request('GET')).json()).backup;
  assert.equal(fetched.data.wallet.cash, 10000);
  const saved = (await (await request('PUT', { expected: first.revision, data: sample })).json()).backup;
  assert.notEqual(saved.revision, first.revision);
  assert.equal((await request('DELETE', { expected: first.revision })).status, 409);
  assert.equal((await request('DELETE', { expected: saved.revision })).status, 200);
  assert.deepEqual(await (await request('GET')).json(), { backup: null });
  assert.ok(calls.every(([who]) => who === owner));
});

test('reject extra credentials, malformed progress, unversioned deletes and oversized streams', async () => {
  const { calls, deps } = server();
  for (const body of ['{', {}, { owner, data: sample, expected: null }, { data: sample, expected: 'abc' },
    { expected: null, data: { ...sample, auth: {} } }, { expected: null, data: { ...sample, wallet: { cash: NaN } } }])
    assert.equal((await send('PUT', body, deps)).status, 400);
  assert.equal((await send('PUT', '{}', deps, 'text/plain')).status, 415);
  assert.equal((await send('POST', '{}', deps)).status, 405);
  assert.equal((await send('DELETE', { expected: null }, deps)).status, 400);
  assert.equal((await send('PUT', 'a'.repeat(maxSnapshotBytes + 256), deps)).status, 413);
  assert.deepEqual(calls, []);
});

test('the UTF-8 snapshot limit excludes the create and update envelopes', async () => {
  const { calls, deps } = server();
  const data = { ...sample, bookmarks: ['ሀ'] };
  let remaining = maxSnapshotBytes - Buffer.byteLength(JSON.stringify(data));
  while (remaining > 10) {
    const length = Math.min(240, remaining - 3); // Include the comma and quotes.
    data.bookmarks.push(String(data.bookmarks.length).padEnd(length, 'x'));
    remaining -= length + 3;
  }
  data.bookmarks[0] += 'x'.repeat(remaining);
  assert.equal(Buffer.byteLength(JSON.stringify(data)), maxSnapshotBytes);
  assert.equal((await send('PUT', { expected: null, data }, deps)).status, 200);
  assert.equal((await send('PUT', { expected: deps.row.revision, data }, deps)).status, 200);
  data.bookmarks[0] += 'x';
  const oversized = await send('PUT', { expected: deps.row.revision, data }, deps);
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), { error: 'TOO_LARGE' });
  assert.equal(calls.length, 2);
});

test('unknown server errors never leak connection details', async () => {
  const { deps } = server();
  deps.execute = async () => { throw Error('private credential'); };
  const res = await send('GET', undefined, deps);
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /private credential/);
});
