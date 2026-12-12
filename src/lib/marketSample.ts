import { type Asset, sampleAsOf, syntheticHistory } from './market';
import type { MarketCandleSeries, MarketQuote, MarketTimeframe } from './marketTypes';

/** Fixed synthetic fixtures, deliberately separate from provider data and its cache. */
export function sampleMarket(asset: Asset, timeframe: MarketTimeframe): { quote: MarketQuote; series: MarketCandleSeries } {
  const history = syntheticHistory(asset);
  const days = history['1D'];
  const previousClose = days[days.length - 2].close;
  const shared = { symbol: asset.symbol, source: 'PipWise synthetic sample', asOf: sampleAsOf, receivedAt: sampleAsOf };
  return {
    quote: { ...shared, price: asset.price, changePercent: (asset.price / previousClose - 1) * 100, kind: 'reference', marketOpen: null },
    series: { ...shared, timeframe, candles: history[timeframe] },
  };
}
