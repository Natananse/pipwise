import { aggregateCandles, Asset, assets, Candle, marketSeed, nextRandom, syntheticHistory, syntheticMinuteScale } from './market';
import { MarketCandleSeries, MarketTimeframe, marketTimeframes, timeframeMilliseconds } from './marketTypes';

export const demoPricingSource = 'moving-demo-v1' as const;
const source = 'PipWise simulated market';
const historyLimit = 120;
export type DemoQuote = { symbol: string; price: number; changePercent: number; asOf: number; source: typeof source };
export type DemoLevel = { label: string; price: number; color: string };
export type DemoSnapshot = { revision: number; asOf: number; originAt: number; quotes: Record<string, DemoQuote> };
type MarketState = { random: number; steps: number; series: Record<MarketTimeframe, MarketCandleSeries> };
type SavedMarket = { version: 1; asOf: number; originAt?: number; quotes: Record<string, DemoQuote>; states: Record<string, MarketState> };

function nextPrice(asset: Asset, previous: number, state: MarketState) {
  // Each instrument has an independent stream. A little prior momentum and
  // variable step size allow runs and pullbacks without a shared trend timer.
  const prior = state.random / 0x80000000 - 1;
  state.random = nextRandom(state.random);
  state.steps++;
  const noise = state.random / 0x80000000 - 1;
  const step = syntheticMinuteScale(asset, true) / Math.sqrt(60);
  const impulse = noise * (0.7 + 0.6 * Math.abs(prior)) + prior * 0.1;
  const increment = step * impulse + (asset.price - previous) / 40000;
  // Whole tick arithmetic keeps the quoted price and every OHLC close equal.
  const scale = 10 ** asset.precision;
  const base = Math.round(asset.price * scale);
  const change = Math.round(increment * scale) || (increment < 0 ? -1 : 1);
  const next = Math.round(previous * scale) + change;
  const limit = Math.floor(base * 1.5);
  // Keep even a boundary quote inside the exact restore and challenge
  // comparisons. For EUR/USD, 1.08472 * 1.5 is just below 1.62708.
  const maximum = limit / scale > asset.price * 1.5 ? limit - 1 : limit;
  return Math.max(Math.ceil(base * 0.5), Math.min(maximum, next)) / scale;
}

function validCandle(candle: Candle) {
  return [candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)
    && candle.time >= 0 && candle.low > 0 && candle.high >= Math.max(candle.open, candle.close)
    && candle.low <= Math.min(candle.open, candle.close);
}

// Earlier saves seeded each timeframe separately. Rebuild their overlap from
// the finest retained bars while preserving older data and the execution mark.
function synchronizeHistory(state: MarketState, precision: number) {
  const scale = 10 ** precision;
  for (const [index, timeframe] of marketTimeframes.entries()) {
    const bars = state.series[timeframe].candles;
    for (const bar of bars) {
      for (const key of ['open', 'high', 'low', 'close'] as const) bar[key] = Math.round(bar[key] * scale) / scale;
      if (!validCandle(bar)) throw new Error('Invalid saved candle.');
    }
    if (index === 0) continue;
    const children = state.series[marketTimeframes[index - 1]].candles;
    for (const bar of aggregateCandles(children, timeframe)) {
      const cursor = (bar.time - bars[0].time) / timeframeMilliseconds[timeframe];
      if (cursor < 0) continue;
      if (bar.time < children[0].time) {
        // The first bucket also contains earlier prices outside the child window.
        bar.open = bars[cursor].open;
        bar.high = Math.max(bar.high, bars[cursor].high);
        bar.low = Math.min(bar.low, bars[cursor].low);
      }
      bars[cursor] = bar;
      const previous = bars[cursor - 1];
      if (previous && previous.close !== bar.open) {
        previous.close = bar.open;
        previous.high = Math.max(previous.high, bar.open);
        previous.low = Math.min(previous.low, bar.open);
      }
    }
  }
}

// All prices, including the initial history, are synthetic. No provider or widget data is used.
export function createDemoMarket({ now = Date.now, seed = 401927 }: { now?: () => number; seed?: number } = {}) {
  const started = Math.max(0, Math.floor(now()));
  let states: Record<string, MarketState> = {};
  let previousEvent = started;
  let snapshot: DemoSnapshot = { revision: 0, asOf: started, originAt: started, quotes: {} };
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };
  // A pending wallet write owns its exact simulated quote. In particular,
  // never let a later autosave overwrite a triggering gap before settlement.
  const holds = new Set<symbol>();
  function hold() {
    const token = Symbol();
    holds.add(token);
    return () => { holds.delete(token); };
  }
  for (const asset of assets) {
    const series = {} as Record<MarketTimeframe, MarketCandleSeries>;
    const history = syntheticHistory(asset, { asOf: started, limit: historyLimit, seed });
    for (const timeframe of marketTimeframes) {
      series[timeframe] = { symbol: asset.symbol, timeframe, candles: history[timeframe], source, asOf: started, receivedAt: started };
    }
    states[asset.symbol] = { random: marketSeed(asset.symbol, seed), steps: 0, series };
    snapshot.quotes[asset.symbol] = { symbol: asset.symbol, price: asset.price, changePercent: 0, asOf: started, source };
  }
  function getQuote(symbol: string) {
    const quote = snapshot.quotes[symbol];
    if (!quote) throw new Error('Unknown practice market.');
    return quote;
  }
  // Timers supply exactly one second of simulation per observed price event.
  // No wall-clock catch-up on resume, restart, timer delays or clock changes.
  // Explicit event times support deterministic sub-minute boundary fixtures.
  function tick(at = previousEvent + 1000) {
    if (holds.size) return;
    const event = Math.floor(at);
    if (!Number.isSafeInteger(event) || event <= previousEvent) return;
    const elapsed = event - previousEvent;
    const time = snapshot.asOf + (elapsed >= timeframeMilliseconds['1m'] ? 1000 : elapsed);
    if (time > 8640000000000000) return;
    previousEvent = event;
    const quotes: Record<string, DemoQuote> = {};
    for (const asset of assets) {
      const state = states[asset.symbol];
      const previous = getQuote(asset.symbol).price;
      const price = nextPrice(asset, previous, state);
      quotes[asset.symbol] = { symbol: asset.symbol, price, changePercent: (price / asset.price - 1) * 100, asOf: time, source };
      for (const timeframe of marketTimeframes) {
        const span = timeframeMilliseconds[timeframe];
        const anchor = Math.floor(time / span) * span;
        const prior = state.series[timeframe];
        let candles = [...prior.candles];
        let last = candles[candles.length - 1];
        if (anchor > last.time) {
          last = { time: anchor, open: previous, high: previous, low: previous, close: previous };
          if (candles.length === historyLimit) candles.shift();
          candles.push(last);
        }
        candles[candles.length - 1] = { ...last, close: price, high: Math.max(last.high, price), low: Math.min(last.low, price) };
        state.series[timeframe] = { ...prior, candles, asOf: time, receivedAt: time };
      }
    }
    snapshot = { revision: snapshot.revision + 1, asOf: time, originAt: snapshot.originAt, quotes };
    notify();
  }
  function getSeries(symbol: string, timeframe: MarketTimeframe) {
    getQuote(symbol);
    return states[symbol].series[timeframe];
  }
  function getLevels(symbol: string, timeframe: MarketTimeframe): DemoLevel[] {
    // Only completed bars contribute: a forming candle cannot move its own reference levels.
    const completed = getSeries(symbol, timeframe).candles.slice(0, -1);
    const prior = completed[completed.length - 1];
    if (!prior) return [];
    const recent = completed.slice(-20);
    return [
      { label: 'Resistance · 20 bars', price: Math.max(...recent.map(candle => candle.high)), color: '#FF9DA5' },
      { label: 'Prior bar high', price: prior.high, color: '#C9AFEB' },
      { label: 'Pivot · prior bar', price: (prior.high + prior.low + prior.close) / 3, color: '#E8D884' },
      { label: 'Prior bar low', price: prior.low, color: '#8FBDDE' },
      { label: 'Support · 20 bars', price: Math.min(...recent.map(candle => candle.low)), color: '#6EE7BE' },
    ];
  }
  function restore(value: unknown) {
    // Object callers keep ownership. Only mutate a private copy during normalization.
    try {
      return restoreText(JSON.stringify(value));
    } catch { return false; }
  }
  function restoreText(raw: string) {
    const restored = decodeSavedMarket(raw);
    if (!restored) return false;
    holds.clear();
    previousEvent = restored.asOf;
    states = restored.states;
    // A challenge can tell a restarted price stream from its original one.
    snapshot = { revision: snapshot.revision + 1, asOf: restored.asOf, originAt: restored.originAt ?? restored.asOf, quotes: restored.quotes };
    notify();
    return true;
  }
  function stringify() {
    return JSON.stringify({ version: 1, asOf: snapshot.asOf, originAt: snapshot.originAt, quotes: snapshot.quotes, states });
  }
  return {
    getQuote, getSeries, getLevels, tick, hold, restore, restoreText, stringify,
    getAsset: (symbol: string): Asset => ({ ...assets.find(asset => asset.symbol === symbol)!, price: getQuote(symbol).price, change: getQuote(symbol).changePercent }),
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    serialize: (): SavedMarket => JSON.parse(stringify()),
  };
}

// Local legacy caches may contain additional fields. A portable snapshot
// must contain only the simulated feed, down to the individual candles.
const symbols = assets.map(asset => asset.symbol);
const candleFields = ['time', 'open', 'high', 'low', 'close'];
function onlyFields(value: object, fields: readonly string[]) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => fields.includes(key));
}

/** Validate before publishing prices. The parsed copy is never shared with a caller's wallet. */
export function decodeSavedMarket(raw: string, portable = false): SavedMarket | null {
  try {
    const saved: SavedMarket = JSON.parse(raw);
    if (portable && (!onlyFields(saved, ['version', 'asOf', 'originAt', 'quotes', 'states'])
      || !onlyFields(saved.quotes, symbols) || !onlyFields(saved.states, symbols))) return null;
    if (saved.version !== 1 || !Number.isSafeInteger(saved.asOf) || saved.asOf > 8640000000000000 || saved.asOf < 0) return null;
    if (saved.originAt !== undefined && (!Number.isSafeInteger(saved.originAt) || saved.originAt < 0 || saved.originAt > saved.asOf)) return null;
    for (const asset of assets) {
      const quote = saved.quotes[asset.symbol];
      const state = saved.states[asset.symbol];
      if (portable && (!onlyFields(quote, ['symbol', 'price', 'changePercent', 'asOf', 'source'])
        || !onlyFields(state, ['random', 'steps', 'series']) || !onlyFields(state.series, marketTimeframes))) return null;
      if (!quote || quote.symbol !== asset.symbol || !Number.isFinite(quote.price) || quote.price < asset.price * 0.5 || quote.price > asset.price * 1.5
        || Number(quote.price.toFixed(asset.precision)) !== quote.price
        || !Number.isFinite(quote.changePercent) || quote.source !== source || quote.asOf !== saved.asOf || !state
        || !Number.isInteger(state.random) || state.random < 0 || state.random > 4294967295 || !Number.isInteger(state.steps) || state.steps < 0) return null;
      for (const timeframe of marketTimeframes) {
        const series = state.series[timeframe];
        if (portable && !onlyFields(series, ['symbol', 'timeframe', 'candles', 'source', 'asOf', 'receivedAt'])) return null;
        if (!series || series.timeframe !== timeframe || series.symbol !== asset.symbol || !Array.isArray(series.candles)
          || series.source !== source || series.asOf !== saved.asOf || series.receivedAt !== saved.asOf
          || !series.candles.length || series.candles.length > historyLimit) return null;
        const candles = series.candles;
        const span = timeframeMilliseconds[timeframe];
        const anchor = Math.floor(saved.asOf / span) * span;
        if (candles.some((candle, i) => (portable && !onlyFields(candle, candleFields))
          || !validCandle(candle) || candle.time !== anchor - (candles.length - 1 - i) * span)
          || candles[candles.length - 1].close !== quote.price) return null;
      }
    }
    for (const asset of assets) {
      synchronizeHistory(saved.states[asset.symbol], asset.precision);
      const quote = saved.quotes[asset.symbol];
      quote.changePercent = (quote.price / asset.price - 1) * 100;
    }
    return saved;
  } catch { return null; }
}

export const demoMarket = createDemoMarket();
