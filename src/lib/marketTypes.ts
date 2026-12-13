import { timeframeMilliseconds, type Candle, type MarketTimeframe } from './market';
export { marketTimeframes, timeframeMilliseconds, type MarketTimeframe } from './market';

export type MarketQuote = {
  symbol: string;
  price: number;
  changePercent: number | null;
  asOf: number;
  receivedAt: number;
  source: string;
  kind: 'live' | 'delayed' | 'reference';
  marketOpen: boolean | null;
};

export type MarketCandleSeries = {
  symbol: string;
  timeframe: MarketTimeframe;
  candles: Candle[];
  source: string;
  asOf: number;
  receivedAt: number;
};

export type MarketArticle = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: number;
  symbols: string[];
  sentiment?: { score: number; relevance: number; entity: string };
};

export type MarketNews = {
  symbol: string;
  articles: MarketArticle[];
  source: string;
  receivedAt: number;
};

export type MarketResource<T> = {
  data: T | null;
  state: 'idle' | 'loading' | 'ready' | 'stale' | 'offline' | 'unavailable' | 'error';
  error: string | null;
  fromCache: boolean;
  lastCheckedAt: number | null;
};

export function candleMaxAge(timeframe: MarketTimeframe) {
  return Math.max(3 * timeframeMilliseconds[timeframe], 30 * 60000);
}

/** Provider timestamps denote bar opens. Its latest daily exchange date alone
 * cannot prove the session has closed. Cached partial bars stay partial. */
export function completedAtCapture(series: MarketCandleSeries, index: number) {
  return !(series.timeframe === '1D' && index === series.candles.length - 1)
    && series.candles[index].time + timeframeMilliseconds[series.timeframe] <= series.receivedAt;
}
