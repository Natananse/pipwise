import { assets, type Asset } from './market';
import { closePosition, exitBreakdown, initialWallet, openOrder, orderCost, summary, validateOrder, type Direction, type Position, type Wallet } from './simulator';
import { isSavedWallet } from './walletPersistence';
import type { Preferences } from './workspace';

const preferred: Record<string,string> = {
  'Gold and Silver': 'XAU/USD', Forex: 'EUR/USD', Cryptocurrency: 'BTC/USD',
  'Oil and Commodities': 'WTI/USD', 'Stocks and Indices': 'SPX/USD',
};
export function suggestedMarket(preferences?: Preferences, last?: string) {
  if (last && assets.some(a => a.symbol === last)) return last;
  const interests = preferences?.markets ?? [];
  return preferred[interests.includes('Gold and Silver') ? 'Gold and Silver' : interests[0]] ?? 'EUR/USD';
}
export function startingTask(p?: Preferences) {
  if (p?.goal === 'Learn financial markets') return 'learn';
  if (p?.goal === 'Understand market analysis') return 'analyse';
  if (p?.experience === 'Intermediate' && p.goal === 'Practice trading') return 'analyse';
  // The suggestion is shown only before the first order, when the journal is empty.
  if (p?.experience === 'Experienced' || p?.experience === 'Intermediate') return 'replay';
  return 'guide';
}
export function sizeHint(asset: Asset) {
  if (asset.symbol === 'USD/JPY') return 1000;
  return asset.price > 10000 ? .01 : asset.price > 3000 ? .1 : asset.price > 100 ? .5 : asset.price > 10 ? 10 : 1000;
}
export function cashDetails(wallet: Wallet, position: Position, quotes: Record<string, number>) {
  const asset = assets.find(a => a.symbol === position.symbol)!;
  const { collateral } = orderCost({ ...asset, price: position.entry }, position.quantity);
  return { ...summary(wallet, quotes), collateral, fee: position.fee };
}
export type Guided = { version: 1; wallet: Wallet; symbol: string; quantity: string; side: Direction; step: 'draft' | 'review' | 'filled' | 'watch' | 'closing' | 'result' };
export function newGuide(asset: Asset): Guided {
  return { version: 1, symbol: asset.symbol, side: 'buy', quantity: String(sizeHint(asset)), step: 'draft', wallet: initialWallet };
}
export function validGuide(g: Guided) {
  if (g?.version !== 1 || !isSavedWallet(g.wallet) || !assets.some(a => a.symbol === g.symbol) ||
    !['buy','sell'].includes(g.side) || typeof g.quantity !== 'string' || g.quantity.length > 32) return false;
  const { positions, history } = g.wallet;
  if (g.step === 'review' || g.step === 'draft') return positions.length === 0 && history.length === 0 && g.wallet.cash === initialWallet.cash;
  const p = g.step === 'result' ? history[0] : positions[0];
  if (g.step === 'result' && (p?.exit === undefined || p.exitFee === undefined)) return false;
  return ['filled','watch','closing','result'].includes(g.step) && positions.length + history.length === 1 &&
    p?.symbol === g.symbol && p.direction === g.side && p.pricingSource === 'moving-demo-v1';
}
export function guideSize(text: string) {
  return /^\d+(?:[.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN;
}

/** Illustration only. Use the simulator's FX conversion and both fee rules
 * without constructing a fill or recording a trade. */
export function guidePreview(g: Guided, asset: Asset) {
  if (g.symbol !== asset.symbol || (g.step !== 'draft' && g.step !== 'review')) return null;
  const quantity = guideSize(g.quantity);
  try {
    const { collateral, fee, required } = validateOrder(g.wallet, asset, g.side, quantity);
    const scenario = { symbol: g.symbol, direction: g.side, quantity, entry: asset.price, fee };
    const flat = exitBreakdown(scenario, asset.price);
    const adversePrice = Number((asset.price * (g.side === 'buy' ? 0.99 : 1.01)).toFixed(asset.precision));
    const adverse = exitBreakdown(scenario, adversePrice);
    return { quantity, collateral, fee, available: Math.max(0, g.wallet.cash - required), flat, adverse, adversePrice };
  } catch { return null; }
}
export function nextGuide(g: Guided, from: Guided['step'], asset: Asset): Guided {
  if (g.step !== from || g.symbol !== asset.symbol) return g;
  if (from === 'draft') return { ...g, step: 'review' };
  if (from === 'review') {
    const wallet = openOrder(g.wallet, asset, g.side, guideSize(g.quantity), undefined, undefined, { pricingSource: 'moving-demo-v1' });
    return { ...g, step: 'filled', wallet };
  }
  if (from === 'filled') return { ...g, step: 'watch' };
  if (from === 'watch') return { ...g, step: 'closing' };
  if (from === 'closing') return { ...g, step: 'result', wallet: closePosition(g.wallet, g.wallet.positions[0].id, asset.price) };
  return g;
}
