const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function harness({ platform = 'android', name = 'chart.csv', size = 100, nativeSize = size, readError, sizeError, canceled = false, modules = true, uri, photoError, encoded = 'iVBORw0KGgo=' } = {}) {
  const calls = [], deletions = [], revoked = [];
  const selected = { name, size, uri: uri || (platform === 'web' ? 'blob:chosen-file' : 'file:///cache/DocumentPicker/chosen-file') };
  const text = async () => { if (readError) throw readError; return 'time,open,high,low,close'; };
  if (platform === 'web') selected.file = { size, text };
  class NativeFile {
    constructor(uri) { this.uri = uri; this.exists = true; }
    get size() { if (sizeError) throw sizeError; return nativeSize; }
    text = text;
    async base64() { if (readError) throw readError; return encoded; }
    delete() { deletions.push(this.uri); this.exists = false; }
  }
  class Reader {
    readAsDataURL() { this.result = 'data:image/png;base64,' + encoded; this.onload(); }
  }
  const imports = {
    expo: { requireOptionalNativeModule: () => modules ? {} : null },
    'react-native': { Platform: { OS: platform } },
    'expo-document-picker': { getDocumentAsync: async options => { calls.push(options); return canceled ? { canceled: true, assets: null } : { canceled: false, assets: [selected] }; } },
    'expo-file-system': { File: NativeFile, Paths: { cache: { uri: 'file:///cache/' } } },
    'expo-image-picker': { launchImageLibraryAsync: async options => { calls.push(options); if (photoError) throw photoError; return { canceled, assets: [{ ...selected, fileName: name, fileSize: size }] }; } },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/chartUploads.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module, exports: module.exports, FileReader: Reader, URL: { revokeObjectURL: uri => revoked.push(uri) },
    require: name => { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name]; },
  });
  return { api: module.exports, calls, deletions, revoked, selected };
}

test('native picker copies only the selected file and removes its cache after reading', async () => {
  for (const name of ['chart.csv', 'chart.png']) {
    const h = harness({ name, size: 9999999, nativeSize: 100 });
    const result = await h.api.pickChartUpload();
    assert.equal(result.size, name.endsWith('.png') ? 8 : 100, 'actual cache size takes precedence over provider metadata');
    assert.equal(h.calls[0].copyToCacheDirectory, true);
    assert.equal(h.calls[0].multiple, false);
    assert.equal(h.calls[0].base64, false);
    assert.deepEqual(h.deletions, [h.selected.uri]);
    if (name.endsWith('.png')) assert.equal(result.uri, 'data:image/png;base64,iVBORw0KGgo=');
    else assert.equal(result.text, 'time,open,high,low,close');
  }
});

test('rejected and unreadable selections also release native cache and browser URLs', async () => {
  for (const platform of ['android', 'web']) {
    for (const options of [{ name: 'private.pdf' }, { size: 4 * 1024 * 1024 }, { size: 0 }, { readError: new Error('Unreadable') }]) {
      const h = harness({ platform, ...options });
      await assert.rejects(h.api.pickChartUpload());
      assert.deepEqual(platform === 'web' ? h.revoked : h.deletions, [h.selected.uri]);
    }
  }
  const metadata = harness({ sizeError: new Error('No metadata') });
  await assert.rejects(metadata.api.pickChartUpload(), /No metadata/);
  assert.deepEqual(metadata.deletions, [metadata.selected.uri]);
});

test('browser images remain displayable after their object URL is revoked', async () => {
  const h = harness({ platform: 'web', name: 'chart.png' });
  const result = await h.api.pickChartUpload();
  assert.equal(result.uri, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(result.base64, 'iVBORw0KGgo=');
  assert.deepEqual(h.revoked, [h.selected.uri]);
  assert.deepEqual(h.deletions, []);
});

test('the data-only picker omits image types and rejects photos even if the provider ignores the filter', async () => {
  for (const platform of ['android', 'web']) {
    const rejected = harness({ platform, name: 'photo.png', readError: new Error('must not read') });
    await assert.rejects(rejected.api.pickChartUpload({ allowImages: false }), /candle file/);
    assert.equal(rejected.calls[0].type.some(type => type.startsWith('image/')), false);
    assert.deepEqual(platform === 'web' ? rejected.revoked : rejected.deletions, [rejected.selected.uri]);
    const valid = harness({ platform });
    assert.equal((await valid.api.pickChartUpload({ allowImages: false })).text, 'time,open,high,low,close');
  }
});

test('Android Downloads can select CSV files for both local replay and chart study', async () => {
  for (const allowImages of [false, true]) {
    const android = harness();
    await android.api.pickChartUpload({ allowImages });
    const types = android.calls[0].type;
    assert.ok(types.includes('text/csv'));
    assert.ok(types.includes('text/comma-separated-values'));
    assert.ok(!types.includes('*/*'));
  }
});

test('canceling or an older installed build never reads or deletes a file', async () => {
  const canceled = harness({ canceled: true });
  assert.equal(await canceled.api.pickChartUpload(), null);
  assert.deepEqual(canceled.deletions, []);
  const outdated = harness({ modules: false });
  await assert.rejects(outdated.api.pickChartUpload(), /updated Android build/);
  assert.deepEqual(outdated.calls, []);
  assert.deepEqual(outdated.deletions, []);
});

test('photo and image-only Files selection are independent of review availability and never delete original URIs', async () => {
  for (const source of ['photos', 'files']) {
    for (const uri of ['content://media/image/12', 'file:///DCIM/photo.png', 'file:///cache/other.png', 'file:///cache/DocumentPicker/../other.png']) {
      const h = harness({ name: 'missing-extension', uri });
      assert.equal((await h.api.pickChartUpload({ source })).mimeType, 'image/png');
      assert.deepEqual(h.deletions, []);
      if (source === 'photos') assert.deepEqual([...h.calls[0].mediaTypes], ['images']);
      else assert.ok(!h.calls[0].type.includes('text/csv'));
    }
    assert.equal(await harness({ canceled: true }).api.pickChartUpload({ source }), null);
  }
  const denied = harness({ photoError: new Error('permission denied') });
  await assert.rejects(denied.api.pickChartUpload({ source: 'photos' }), /Files/);
});
test('actual image signature wins over extension and mislabeled non-images are rejected', async () => {
  for (const [encoded, mime] of [['/9j/AA==','image/jpeg'],['UklGRiIAAABXRUJQ','image/webp']]) {
    const h = harness({ name: 'wrong.png', encoded });
    assert.equal((await h.api.pickChartUpload({ source: 'files' })).mimeType, mime);
  }
  const bad = harness({ name: 'document.png', encoded: 'bm90IHBuZw==' });
  await assert.rejects(bad.api.pickChartUpload({ source: 'files' }), /PNG/);
  assert.deepEqual(bad.deletions, [bad.selected.uri]);
  await assert.rejects(harness({ size: 13 * 1024 * 1024 }).api.pickChartUpload({ source: 'files' }), /3 MB/);
});
