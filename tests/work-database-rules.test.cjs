const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const withWorkDatabaseRules = require('../plugins/withWorkDatabaseRules.cjs');

test('release prebuild preserves the Room constructor used by WorkManager at startup', async t => {
  const { plugins } = require('../app.json').expo;
  assert.ok(plugins.includes('./plugins/withWorkDatabaseRules.cjs'));
  const platformProjectRoot = await mkdtemp(join(tmpdir(), 'pipwise-r8-'));
  t.after(() => rm(platformProjectRoot, { recursive: true, force: true }));
  await mkdir(join(platformProjectRoot, 'app'));
  const file = join(platformProjectRoot, 'app', 'proguard-rules.pro');
  const original = '# Existing app rules\n-keep class example.Existing';
  await writeFile(file, original);
  const { mods } = withWorkDatabaseRules({});
  const run = () => mods.android.dangerous({ modRequest: { platformProjectRoot } });
  await run();
  const rules = await readFile(file, 'utf8');
  assert.ok(rules.startsWith(original + '\n'));
  assert.match(rules, /^-keep class androidx\.work\.impl\.WorkDatabase$/m);
  assert.match(rules, /^-keep class androidx\.work\.impl\.WorkDatabase_Impl \{ public <init>\(\); \}$/m);
  for (const merger of ['OverwritingInputMerger', 'ArrayCreatingInputMerger']) {
    assert.ok(rules.split('\n').includes(`-keep class androidx.work.${merger} { public <init>(); }`));
  }
  await run();
  assert.equal(await readFile(file, 'utf8'), rules);
});
