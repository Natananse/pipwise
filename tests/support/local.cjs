const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
// Compile the same TypeScript imported by Metro. Block implicit native and network modules.
function local(overrides = {}, globals = {}) {
  const cache = new Map();
  function load(name, folder = process.cwd()) {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    const file = ['.ts', '.tsx'].map(ext => path.resolve(folder, name + ext)).find(p => fs.existsSync(p));
    if (!file) throw Error('Unmocked dependency ' + name);
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: next => load(next, path.dirname(file)), Date, Math, Intl, URL, Error, setTimeout, clearTimeout, TextEncoder, ...globals }, { filename:file });
    cache.set(file, module.exports);
    return module.exports;
  }
  return load;
}
module.exports = { local };
