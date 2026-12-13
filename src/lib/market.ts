export type Asset = {
  symbol: string;
  name: string;
  category: string;
  price: number;
  change: number;
  mark: string;
  precision: number;
};
export const assets: Asset[] = [
  {
    symbol: "EUR/USD",
    name: "Euro / US Dollar",
    category: "Forex",
    price: 1.08472,
    change: 0.24,
    mark: "€",
    precision: 5,
  },
  {
    symbol: "GBP/USD",
    name: "British Pound / US Dollar",
    category: "Forex",
    price: 1.27184,
    change: -0.12,
    mark: "£",
    precision: 5,
  },
  {
    symbol: "BTC/USD",
    name: "Bitcoin",
    category: "Crypto",
    price: 67432.8,
    change: 2.34,
    mark: "₿",
    precision: 2,
  },
  {
    symbol: "XAU/USD",
    name: "Gold / US Dollar",
    category: "Metals",
    price: 2341.5,
    change: 0.68,
    mark: "Au",
    precision: 2,
  },
  {
    symbol: "WTI/USD",
    name: "Crude Oil",
    category: "Commodities",
    price: 78.64,
    change: -0.43,
    mark: "Oil",
    precision: 2,
  },
  {
    symbol: "SPX/USD",
    name: "S&P 500 Index",
    category: "Indices",
    price: 5280.32,
    change: 0.87,
    mark: "S&P",
    precision: 2,
  },
  {
    symbol: "USD/JPY",
    name: "US Dollar / Japanese Yen",
    category: "Forex",
    price: 157.849,
    change: -0.18,
    mark: "¥",
    precision: 3,
  },
];
export type Candle = {
  open: number;
  close: number;
  high: number;
  low: number;
  time: number;
};
export interface MarketDataService {
  candles(asset: Asset, timeframe: string): Promise<Candle[]>;
}
export const marketTimeframes = ['1m', '5m', '15m', '1h', '4h', '1D'] as const;
export type MarketTimeframe = typeof marketTimeframes[number];
export const timeframeMilliseconds: Record<MarketTimeframe, number> = {
  '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1D': 86400000,
};

export function marketSeed(value: string, seed: number) {
  let result = seed >>> 0;
  for (let i = 0; i < value.length; i++) result = Math.imul(result ^ value.charCodeAt(i), 16777619) >>> 0;
  return result || 1;
}
export function nextRandom(state: number) { return (Math.imul(state, 1664525) + 1013904223) >>> 0; }

/** Fold chronological candles into UTC periods. The final period may still be forming. */
export function aggregateCandles(candles: readonly Candle[], timeframe: MarketTimeframe): Candle[] {
  const span = timeframeMilliseconds[timeframe];
  const bars: Candle[] = [];
  for (const candle of candles) {
    const time = Math.floor(candle.time / span) * span;
    const last = bars[bars.length - 1];
    if (!last || last.time !== time) {
      bars.push({ ...candle, time });
    } else {
      last.high = Math.max(last.high, candle.high);
      last.low = Math.min(last.low, candle.low);
      last.close = candle.close;
    }
  }
  return bars;
}

export const sampleAsOf = Date.UTC(2026, 9, 30, 16, 23, 30);

/** Shared scale for the seeded candles and subsequent one-second price walk.
 * A coarse quote (e.g. WTI at $0.01 precision) needs room for 60 rounded
 * steps. The minimum keeps a new minute comparable to its initial history. */
export function syntheticMinuteScale(asset: Asset, moving: boolean) {
  const scale = asset.price * (asset.category === 'Crypto' ? 0.0008 : 0.0003);
  return moving ? Math.max(scale, 12 * 10 ** -asset.precision) : scale;
}

/** Build one price path backwards from the executable quote. Aggregate each
 * overlapping window and synthesize only the older, non-overlapping prefix.
 * This avoids generating 120 days of minute bars at app startup. */
export function syntheticHistory(asset: Asset, options?: { asOf: number; limit: number; seed: number }) {
  const { asOf, limit, seed } = options ?? { asOf: sampleAsOf, limit: 110, seed: 91827 };
  if (!Number.isSafeInteger(asOf) || asOf < 0 || !Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid simulated history window.');
  const result = {} as Record<MarketTimeframe, Candle[]>;
  let state = marketSeed(asset.symbol + ':history', seed);
  const random = () => (state = nextRandom(state)) / 4294967296;
  const ticks = 10 ** asset.precision;
  const round = (price: number) => Math.round(price * ticks) / ticks;
  let bars: Candle[] = [];
  for (const [i, timeframe] of marketTimeframes.entries()) {
    const span = timeframeMilliseconds[timeframe];
    const nextSpan = timeframeMilliseconds[marketTimeframes[i + 1] ?? timeframe];
    const anchor = Math.floor(asOf / span) * span;
    // Include the whole oldest parent bucket before trimming this timeframe.
    const start = Math.max(0, Math.floor((anchor - (limit - 1) * span) / nextSpan) * nextSpan);
    const volatility = syntheticMinuteScale(asset, !!options) * Math.sqrt(span / 60000);
    const prefix: Candle[] = [];
    let close = bars[0]?.open ?? asset.price;
    for (let time = bars.length ? bars[0].time - span : anchor; time >= start; time -= span) {
      if (options && timeframe === '1m' && time === anchor) {
        // The moving market starts with a single known tick.
        prefix.push({ time, open: close, high: close, low: close, close });
        continue;
      }
      const change = (random() * 2 - 1) * volatility + (asset.price - close) * 0.03;
      const open = round(Math.max(asset.price * 0.6, Math.min(asset.price * 1.4, close + change)));
      const high = round(Math.max(open, close) + random() * volatility * 0.6);
      const low = round(Math.min(open, close) - random() * volatility * 0.6);
      prefix.push({ time, open, high, low, close });
      close = open;
    }
    bars = prefix.reverse().concat(bars);
    result[timeframe] = bars.slice(-limit);
    if (marketTimeframes[i + 1]) bars = aggregateCandles(bars, marketTimeframes[i + 1]);
  }
  return result;
}

export function generateCandles(asset: Asset, timeframe = "1h"): Candle[] {
  if (!marketTimeframes.includes(timeframe as MarketTimeframe)) throw new Error('Unsupported chart timeframe.');
  return syntheticHistory(asset)[timeframe as MarketTimeframe];
}
export const marketData: MarketDataService = {
  candles: async (asset, timeframe) => generateCandles(asset, timeframe),
};
/** A small fee or loss must not appear as a zero-dollar result. */
export function money(value: number | null) {
  if (value === null || !Number.isFinite(value)) return '—';
  const amount = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (amount > 0 && amount < 0.000001) return sign + '<$0.000001';
  return sign + '$' + amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: amount < 0.01 ? 6 : 2,
  });
}
export const price = (a: Asset) => a.price.toFixed(a.precision);

/** USD-base FX quantities already represent dollars; other supported assets quote in USD. */
export function usdNotional(asset: Asset, quantity: number) {
  return asset.symbol.startsWith('USD/') ? quantity : asset.price * quantity;
}
