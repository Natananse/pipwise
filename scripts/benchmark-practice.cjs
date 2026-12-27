// Run from the repository root with the review commit available locally.
// Timings cover pure JavaScript paths, excluding rendering, the disk and the bridge.
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { strict: assert } = require('node:assert');
const ts = require('typescript');
const revision = '1a8d0589ae495b0a502a5157992accfe60edb360';
function compile(read) {
  const cache = new Map();
  function load(name) {
    if (!cache.has(name)) {
      const file = 'src/lib/' + name.slice(2) + '.ts';
      const { outputText } = ts.transpileModule(read(file), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      });
      const exports = {};
      Function('exports', 'require', outputText)(exports, load);
      cache.set(name, exports);
    }
    return cache.get(name);
  }
  return { ...load('./demoMarket'), ...load('./chartViewport') };
}

const baseline = compile(file => execFileSync('git', ['show', revision + ':' + file], { encoding: 'utf8' }));
const current = compile(file => readFileSync(file, 'utf8'));
const options = { now: () => Date.UTC(2026, 11, 27, 10) };
const feed = baseline.createDemoMarket(options);
const next = current.createDemoMarket(options);
function compare(label, runs, prepare, before, after) {
  const times = [[], []];
  for (let i = -3; i < runs; i++) {
    const input = prepare();
    const output = [];
    for (const j of i % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now();
      output[j] = [before, after][j](input);
      const duration = performance.now() - start;
      if (i >= 0) times[j].push(duration);
    }
    assert.equal(output[0], output[1]);
  }
  console.log(label, ...times.map(values => values.sort((a,b) => a-b)[Math.floor(runs/2)].toFixed(3)));
}
console.log(process.version, 'median ms per operation, review then candidate');
compare('encode', 101, () => { feed.tick(); next.tick(); }, () => JSON.stringify(feed.serialize()), next.stringify);
compare('validate', 31, () => { feed.tick(); return JSON.stringify(feed.serialize()); },
  raw => baseline.createDemoMarket().restore(JSON.parse(raw)), raw => Boolean(current.decodeSavedMarket(raw)));

const candles = Array.from({ length: 120 }, (_, i) => ({
  time: i * 60000, open: 1.084 + i * 0.0001, high: 1.087 + i * 0.0001,
  low: 1.082 + i * 0.0001, close: 1.084 + i * 0.0001 + 0.001 * Math.sin(i),
}));
const layout = { left: 8, top: 16, width: 228, height: 288, precision: 5 };
function chartBatch(api, mode) {
  const series = api.prepareChartData(candles, true);
  return () => {
    let length = 0;
    for (let i = 0; i < 2000; i++) {
      const geometry = api.buildChartGeometry(series, { start: (i % 600) / 8, count: 28 }, layout, false, 162, 0, mode);
      length += mode === 'Line' ? geometry.linePath.length : geometry.upBodyPath.length;
    }
    return length;
  };
}
for (const mode of ['Candles', 'Line']) {
  compare(mode + ' × 2000', 9, () => {}, chartBatch(baseline, mode), chartBatch(current, mode));
}
