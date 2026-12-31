const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

const load = local({
  react: { createElement: (type, props, ...children) => ({ type, ...props, children }) },
  'react-native': { View: 'View' }, 'react-native-svg': { default: 'Svg', Circle: 'Circle' },
  '../lib/theme': { useTradeColors: () => ({ accent: 'blue', average: 'amber', down: 'red' }) },
  './design': { Label: 'Label' },
});
const { RiskRing } = load('src/components/RiskRing');
const { estimateOrderRisk } = load('src/lib/orderRisk');
const { assets } = load('src/lib/market');
const euro = { ...assets.find(asset => asset.symbol === 'EUR/USD'), price: 1.086 };

test('risk ring, fee breakdown and spoken risk agree at both sides of the small-risk threshold', () => {
  for (const [risk, percent, dollars] of [
    [{ amount: 0, percent: 0, band: 'green' }, '0.00%', '$0.00'],
    [estimateOrderRisk(euro, 'buy', 100, 1.08, 10000), '<0.01%', '$0.64'],
    [{ amount: 1, percent: 0.01, band: 'green' }, '0.01%', '$1.00'],
  ]) {
    const ring = RiskRing({ risk });
    assert.equal(ring.children[0].children[1].children[0], percent);
    assert.equal(ring.children[1].children[1].children[0], dollars + ' · ' + percent + ' of equity, including fees');
    assert.ok(ring.accessibilityLabel.includes(percent + ' of equity including fees'));
    assert.ok(ring.accessibilityLabel.includes(dollars));
    assert.ok(ring.accessibilityLabel.includes('Close manually.'));
  }
});
test('an automatic simulated stop announces execution risk without prompting a manual exit', () => {
  const ring = RiskRing({ risk: estimateOrderRisk(euro,'buy',1000,1.08,10000), automatic: true });
  assert.match(ring.accessibilityLabel, /automatic stop target/);
  assert.match(ring.accessibilityLabel, /price gap/);
  assert.doesNotMatch(ring.accessibilityLabel, /manually/);
});

test('Amharic spoken risk announces manual closing only for a real estimate', () => {
  const ring = RiskRing({ risk: estimateOrderRisk(euro, 'buy', 100, 1.08, 10000), am: true });
  assert.match(ring.accessibilityLabel, /\$0\.64.*<0\.01%.*ግብይቱን እርስዎ ይዝጉት/);
  const missing = RiskRing({ risk: estimateOrderRisk(euro, 'buy', 100, 1.08, null), am: true });
  assert.equal(missing.accessibilityLabel, missing.children[1].children[1].children[0]);
  assert.match(missing.accessibilityLabel, /ዋጋው ስላልተገኘ/);
  assert.doesNotMatch(missing.accessibilityLabel, /%|\$/);
});
test('unavailable equity has a spoken explanation and no fabricated risk', () => {
  const ring = RiskRing({ risk: estimateOrderRisk(euro, 'buy', 100, 1.08, null) });
  assert.equal(ring.children[0].children[1].children[0], '—');
  assert.equal(ring.children[1].children[1].children[0], 'Price unavailable · equity unknown');
  assert.equal(ring.accessibilityLabel, 'Price unavailable · equity unknown');
});
