import { assets, generateCandles, type MarketTimeframe } from './market';

// Keep this version's cases stable so a saved answer always scores against the same chart.
const cases: [string, MarketTimeframe][] = [
  ['USD/JPY', '4h'], ['EUR/USD', '1h'], ['BTC/USD', '15m'], ['GBP/USD', '1D'],
  ['XAU/USD', '5m'], ['WTI/USD', '1m'], ['SPX/USD', '1D'], ['USD/JPY', '1m'],
  ['EUR/USD', '15m'], ['BTC/USD', '1h'],
];
export const practiceRoundCount = cases.length;
export type Prediction = 'up' | 'down';
/** Future candles are held back until a choice is made; the exercise has no wallet stakes. */
export function chartPracticeRound(index: number, set = 0) {
  const [symbol, frame] = cases[index];
  const asset = assets.find(item => item.symbol === symbol)!;
  const candles = generateCandles(asset, frame);
  const split = 48 + (10 + index * 3 + set * 17) % 56;
  const visible = candles.slice(split - 48, split);
  const future = candles.slice(split, split + 5);
  const entry = visible[visible.length - 1].close;
  const exit = future[future.length - 1].close;
  const result: Prediction | 'flat' = exit === entry ? 'flat' : exit > entry ? 'up' : 'down';
  return { id: set ? `chart-practice-v2-${index}-set-${set}` : `chart-practice-v2-${index}`, asset, frame, visible, future, entry, exit, result };
}
