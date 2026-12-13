import { Asset, assets, usdNotional } from "./market";
export type Direction = "buy" | "sell";
export type EntryPlan = Readonly<{ reason: string; plannedExit: string; quantity: number; lossLimit?: number }>;
export type Reflection = {
  answer: 'yes' | 'changed' | 'none' | 'skip';
  note: string;
  emotion?: string;
  reviewedAt: string;
};
export type Position = {
  id: string;
  symbol: string;
  direction: Direction;
  quantity: number;
  entry: number;
  fee: number;
  opened: string;
  stopLoss?: number;
  takeProfit?: number;
  closed?: string;
  pnl?: number;
  /** Absent on saved positions from the original fixed-price simulator. */
  pricingSource?: 'moving-demo-v1';
  exit?: number;
  /** Recorded separately since older history only stored the net result. */
  exitFee?: number;
  entryPlan?: EntryPlan;
  journal?: Reflection;
};
export type Wallet = {
  cash: number;
  positions: Position[];
  history: Position[];
};
export const initialWallet: Wallet = {
  cash: 10000,
  positions: [],
  history: [],
};
export const feeRate = 0.0002;
export function orderCost(asset: Asset, quantity: number) {
  const collateral = usdNotional(asset, quantity);
  const fee = collateral * feeRate;
  return { collateral, fee, required: collateral + fee };
}

function collateralUSD(p: Position) {
  const asset = assets.find((a) => a.symbol === p.symbol)!;
  return usdNotional({ ...asset, price: p.entry }, p.quantity);
}
type Exposure = Pick<Position, 'symbol' | 'direction' | 'entry' | 'quantity' | 'pricingSource'>;
export function pnl(p: Exposure, quote?: number) {
  const mark = quote ?? (p.pricingSource === 'moving-demo-v1' ? undefined : assets.find((a) => a.symbol === p.symbol)!.price);
  if (mark == null || !Number.isFinite(mark) || mark <= 0) return null;
  const quoteProfit = (mark - p.entry) * p.quantity * (p.direction === "buy" ? 1 : -1);
  // For USD/JPY the price movement is in yen. Convert it at the current yen-per-dollar mark.
  const gain = p.symbol.startsWith('USD/') ? quoteProfit / mark : quoteProfit;
  if (!Number.isFinite(gain)) throw new Error('The simulated result is out of range.');
  return gain;
}
/** Net performance includes both fees. Only the exit fee is still due in cash. */
export function exitBreakdown(p: Exposure & { fee: number }, exit: number) {
  const asset = assets.find(a => a.symbol === p.symbol);
  if (!asset) throw new Error('Unknown practice market.');
  if (!Number.isFinite(exit) || exit <= 0) throw new Error('A valid simulated quote is required.');
  const gross = pnl(p, exit);
  if (gross === null) throw new Error('Price unavailable');
  const exitFee = orderCost({ ...asset, price: exit }, p.quantity).fee;
  const net = gross - p.fee - exitFee;
  if (!Number.isFinite(net)) throw new Error('The simulated result is out of range.');
  return { gross, exitFee, net };
}

export function summary(w: Wallet, quotes?: Record<string, number>) {
  const reserved = w.positions.reduce((s, p) => s + collateralUSD(p), 0);
  let unrealized: number | null = 0;
  for (const p of w.positions) {
    const gain = pnl(p, p.pricingSource === 'moving-demo-v1' ? quotes?.[p.symbol] : undefined);
    if (gain === null) { unrealized = null; break; }
    unrealized += gain;
  }
  return {
    available: w.cash,
    balance: w.cash + reserved,
    reserved,
    unrealized,
    equity: unrealized === null ? null : w.cash + reserved + unrealized,
    realized: w.history.reduce((s, p) => s + (p.pnl || 0), 0),
  };
}
export function validateOrder(
  w: Wallet,
  asset: Asset,
  direction: Direction,
  quantity: number,
  stopLoss?: number,
  takeProfit?: number,
) {
  if (!Number.isFinite(asset.price) || asset.price <= 0)
    throw new Error('A valid simulated quote is required.');
  if (!assets.some(item => item.symbol === asset.symbol)) throw new Error('Unknown practice market.');
  if (direction !== 'buy' && direction !== 'sell') throw new Error('Select buy or sell.');
  if (!Number.isFinite(quantity) || quantity <= 0)
    throw new Error("Enter a quantity greater than zero.");
  const cost = orderCost(asset, quantity);
  if (!Number.isFinite(cost.required) || cost.fee <= 0 || !Number.isFinite(w.cash) || w.cash - cost.required === w.cash)
    throw new Error('Enter a trade size within the supported range.');
  // A full allocation can exceed cash by one rounding unit after fee arithmetic.
  if (cost.required - w.cash > Number.EPSILON * w.cash)
    throw new Error("Insufficient virtual funds. Reduce your quantity.");
  if (
    stopLoss !== undefined &&
    (!Number.isFinite(stopLoss) ||
      stopLoss <= 0 ||
      (direction === "buy" ? stopLoss >= asset.price : stopLoss <= asset.price))
  )
    throw new Error(
      "Stop loss must be below a buy entry or above a sell entry.",
    );
  if (
    takeProfit !== undefined &&
    (!Number.isFinite(takeProfit) ||
      takeProfit <= 0 ||
      (direction === "buy"
        ? takeProfit <= asset.price
        : takeProfit >= asset.price))
  )
    throw new Error(
      "Take profit must be above a buy entry or below a sell entry.",
    );
  return cost;
}

export function openOrder(
  w: Wallet,
  asset: Asset,
  direction: Direction,
  quantity: number,
  stopLoss?: number,
  takeProfit?: number,
  options?: { pricingSource: 'moving-demo-v1'; entryPlan?: Omit<EntryPlan, 'quantity'> },
): Wallet {
  const { fee, required } = validateOrder(w, asset, direction, quantity, stopLoss, takeProfit);
  const plan = options?.entryPlan;
  if (plan && (typeof plan.reason !== 'string' || plan.reason.length > 280
    || typeof plan.plannedExit !== 'string' || plan.plannedExit.length > 280
    || (plan.lossLimit !== undefined && (!Number.isFinite(plan.lossLimit) || plan.lossLimit <= 0))))
    throw new Error('Check your optional plan and enter a positive loss limit in dollars.');
  const p: Position = {
    id: Date.now().toString() + Math.random().toString(36).slice(2),
    symbol: asset.symbol,
    direction,
    quantity,
    entry: asset.price,
    fee,
    opened: new Date().toISOString(),
    stopLoss,
    takeProfit,
    ...(options ? { pricingSource: options.pricingSource } : {}),
    ...(plan ? { entryPlan: { reason: plan.reason.trim(), plannedExit: plan.plannedExit.trim(), lossLimit: plan.lossLimit, quantity } } : {}),
  };
  return { ...w, cash: Math.max(0, w.cash - required), positions: [p, ...w.positions] };
}
export function closePosition(w: Wallet, id: string, quote?: number): Wallet {
  const p = w.positions.find((p) => p.id === id);
  if (!p) throw new Error("Position already closed.");
  if (p.pricingSource === 'moving-demo-v1' && (!Number.isFinite(quote) || quote! <= 0))
    throw new Error('A current simulated quote is required to close this position.');
  const asset = assets.find((a) => a.symbol === p.symbol)!;
  const exit = p.pricingSource === 'moving-demo-v1' ? quote! : asset.price;
  const { gross, net, exitFee } = exitBreakdown(p, exit);
  const cash = w.cash + collateralUSD(p) + gross - exitFee;
  if (!Number.isFinite(cash)) throw new Error('The simulated balance is out of range.');
  return {
    cash,
    positions: w.positions.filter((p) => p.id !== id),
    history: [
      { ...p, exit, exitFee, closed: new Date().toISOString(), pnl: net },
      ...w.history,
    ],
  };
}
