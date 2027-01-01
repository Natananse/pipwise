const { test } = require('node:test');
const assert = require('node:assert/strict');
const { local } = require('./support/local.cjs');

// Deliver the same layout events as rotation and inspect the actual SVG props.
function chartScreen() {
  let measured = 0;
  const react = {
    createElement(type, props, ...children) {
      return typeof type === 'function' ? type({ ...props, children }) : { type, ...props, children };
    },
    useState() { return [measured, width => { measured = width; }]; },
    Fragment: 'Fragment',
  };
  const load = local({
    react: { default: react, ...react },
    'react-native': { View: 'View' },
    'react-native-svg': { default: 'Svg', Line: 'Line', Rect: 'Rect', Text: 'Text', Path: 'Path', Circle: 'Circle' },
    './design': { Label: 'Label' }, '../lib/theme': { fonts: {} },
  });
  const { LessonChart } = load('src/components/LessonChart');
  const { PredictionChart } = load('src/components/PredictionChart');
  const elements = node => Array.isArray(node) ? node.flatMap(elements)
    : node && typeof node === 'object' ? [node, ...elements(node.children)] : [];
  function render(component, props, width) {
    const onLayout = elements(component(props)).find(n => n.onLayout)?.onLayout;
    if (onLayout) onLayout({ nativeEvent: { layout: { width } } });
    const nodes = elements(component(props));
    const svg = nodes.find(n => n.type === 'Svg');
    if (svg) {
      assert.equal(svg.width, width);
      assert.equal(svg.viewBox, '0 0 ' + width + ' ' + svg.height);
    }
    return nodes;
  }
  return {
    lesson: (width, id, attempt = {}) => render(LessonChart, { id, language: 'am', attempt: { answers: [], ...attempt } }, width),
    prediction: (width, candles, props = {}) => render(PredictionChart, {
      candles, precision: 2, split: candles.length, revealed: false, indicators: true, ...props,
    }, width),
  };
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
const bodies = nodes => nodes.filter(n => n.type === 'Rect');
const wicks = nodes => nodes.filter(n => n.type === 'Line' && n.x1 === n.x2 && !n.strokeDasharray);

test('sparse lesson charts stay centered and narrow at measured phone and landscape widths', () => {
  const screen = chartScreen();
  for (const width of [214, 290.5, 630, 214]) {
    const nodes = screen.lesson(width, 'timeframes');
    const bars = bodies(nodes), lines = wicks(nodes);
    assert.equal(bars.length, 5);
    assert.equal(lines.length, 5);
    const step = lines[1].x1 - lines[0].x1;
    near(lines[0].x1 - 6, width - 54 - lines.at(-1).x1);
    bars.forEach((bar, i) => {
      assert.ok(bar.width >= 5 && bar.width <= 10);
      near(bar.width, step * 0.60);
      near(lines[i].x1, lines[0].x1 + i * step);
      near(bar.x + bar.width / 2, lines[i].x1);
      assert.equal(lines[i].strokeWidth, 1);
      assert.equal(bar.rx, undefined);
      assert.equal(bar.fill, i === 2 ? '#FF988C' : '#4BE4BB');
    });
    const single = screen.lesson(width, 'candles');
    const [body] = bodies(single), [wick] = wicks(single);
    near(wick.y1, 30);
    near(wick.y2, 160);
    near(body.y, 160 - 130 * (103 - 98) / 8);
    near(body.y + body.height, 160 - 130 * (100 - 98) / 8);
  }
});

test('lesson reveal rules keep highs, lows and reflection bars hidden until eligible', () => {
  const screen = chartScreen();
  const hidden = screen.lesson(320, 'chart-types');
  assert.equal(bodies(hidden).length, 0);
  assert.equal(hidden.filter(n => n.type === 'Path').length, 1);
  assert.equal(bodies(screen.lesson(320, 'chart-types', { step: 1 })).length, 2);
  assert.equal(screen.lesson(320, 'backtesting').some(n => n.type === 'Svg'), false);
  assert.equal(bodies(screen.lesson(320, 'backtesting', { checked: true })).length, 5);
});

test('prediction practice keeps proportional candles and the reveal aligned across rotations and history settings', () => {
  const screen = chartScreen();
  const { chartPracticeRound } = local()('src/lib/chartPractice');
  const round = chartPracticeRound(0);
  const all = [...round.visible, ...round.future];
  for (const width of [266, 365, 810, 266]) for (const fullHistory of [false,true]) {
    const props = { split: 48, fullHistory };
    const visible = screen.prediction(width, round.visible, props);
    const stillHidden = screen.prediction(width, all, props);
    assert.equal(JSON.stringify(stillHidden), JSON.stringify(visible));
    const bars = bodies(visible);
    if (fullHistory) assert.equal(bars.length, 48);
    else assert.ok(bars.length >= 13 && bars.length <= 32);
    assert.equal(wicks(visible).length, bars.length);
    const slot = Math.min(16, (width - 8 - 56) / (bars.length + 5));
    near(bars[0].width, 0.6 * slot);
    near(bars[1].x - bars[0].x, slot);
    const shown = screen.prediction(width, all, { ...props, revealed: true });
    assert.equal(bodies(shown).length, bars.length + 5);
    assert.ok(bodies(shown).at(-1).x + bars[0].width < width - 56);
    const separator = shown.find(n => n.strokeDasharray === '4 4');
    near(separator.x1, (wicks(shown)[bars.length - 1].x1 + wicks(shown)[bars.length].x1) / 2);
    near(separator.x1, visible.find(n => n.strokeDasharray === '4 4').x1);
    bars.forEach((body, i) => {
      near(body.x, bodies(shown)[i].x);
      near(body.width, bodies(shown)[i].width);
    });
    if (!fullHistory) {
      assert.ok(bars[0].width >= 5 && bars[0].width <= 10);
      assert.equal(wicks(visible)[0].strokeWidth, 1);
    }
  }
});

test('all practice rounds use one padded OHLC projection and the previous six closes for their first visible SMA', () => {
  const screen = chartScreen();
  const { chartPracticeRound, practiceRoundCount } = local()('src/lib/chartPractice');
  for (let i = 0; i < practiceRoundCount; i++) {
    const round = chartPracticeRound(i);
    const nodes = screen.prediction(368, round.visible, { precision: round.asset.precision, height: 270 });
    const bars = bodies(nodes), lines = wicks(nodes);
    const history = round.visible.slice(-bars.length);
    const scale = (lines[0].y2 - lines[0].y1) / (history[0].high - history[0].low);
    const y = price => lines[0].y1 + (history[0].high - price) * scale;
    bars.forEach((body, j) => {
      const { open, high, low, close } = history[j];
      assert.ok(lines[j].y1 > 16 && lines[j].y2 < 242);
      near(lines[j].y1, y(high));
      near(lines[j].y2, y(low));
      near(body.y + body.height / 2, (y(open) + y(close)) / 2);
      near(body.height, Math.max(1, Math.abs(y(open) - y(close))));
      assert.ok(body.height <= body.width * 5.5 + 1e-7);
    });
    const start = round.visible.length - bars.length;
    const sma = round.visible.slice(start-6, start+1).reduce((sum, bar) => sum + bar.close, 0) / 7;
    const path = nodes.find(n => n.type === 'Path' && n.stroke === '#F7D97A').d;
    near(Number(path.split(' ')[0].split(',')[1]), y(sma));
  }
});

test('the walkthrough uses the full plot and a doji is a horizontal one-dp body at its close', () => {
  const bars = Array.from({ length: 20 }, (_, i) => ({
    time: i * 60000, open: 10, high: 12, low: 8, close: i === 1 ? 9 : 10,
  }));
  const nodes = chartScreen().prediction(308, bars, { current: true, split: 0, height: 180 });
  const [doji, down] = bodies(nodes);
  near(doji.width, (308 - 8 - 56) / 20 * 0.6);
  near(doji.height, 1);
  near(doji.y + 0.5, (40 + 180 - 28) / 2);
  assert.equal(doji.fill, '#60C484');
  assert.equal(down.fill, '#F18483');
  near(down.y, doji.y + 0.5);
});
