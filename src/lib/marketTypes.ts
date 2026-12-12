import type { Candle, MarketTimeframe } from './market';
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
