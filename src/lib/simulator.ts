import { Asset, assets, usdNotional } from "./market";
import { contractFor, lotQuantity } from './contracts';
export type Direction = "buy" | "sell";
export type OrderSettings = Readonly<{ lots: number; leverage: number; automaticExits: boolean }>;
type PracticeOrder = OrderSettings & { quotes: Record<string, number> };
type FillOptions = { pricingSource: 'moving-demo-v1'; entryPlan?: Omit<EntryPlan, 'quantity'> };
export type ExitReason = 'manual' | 'stop-loss' | 'take-profit' | 'stop-out';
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
  /** Older positions reserve the full entry value and carry reminders only. */
  contractVersion?: 1;
  lots?: number;
  leverage?: number;
  entryMargin?: number;
  automaticExits?: boolean;
  exitReason?: ExitReason;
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
export function orderCost(asset: Asset, quantity: number, leverage = 1) {
  const exposure = usdNotional(asset, quantity);
  const margin = exposure / leverage;
  const fee = exposure * feeRate;
  return { exposure, margin, collateral: margin, fee, required: margin + fee };
}

/** Allow one floating-point rounding unit at the scale of the calculation.
 * Subtracting two prices can introduce error at the full exposure scale. */
export function exceedsBudget(amount: number, limit: number, scale = limit) {
  return amount - limit > Number.EPSILON * Math.max(amount, scale);
}

export function reservedMargin(p: Position) {
  if (p.entryMargin !== undefined) return p.entryMargin;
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

export const marginWarningLevel = 100;
export const stopOutLevel = 50;
function leveraged(p: Position) {
  return p.contractVersion === 1 && (p.leverage ?? 1) > 1;
}

function valuation(w: Wallet, quotes?: Record<string, number>) {
  const reserved = w.positions.reduce((s, p) => s + reservedMargin(p), 0);
  let unrealized: number | null = 0;
  for (const p of w.positions) {
    const gain = pnl(p, p.pricingSource === 'moving-demo-v1' ? quotes?.[p.symbol] : undefined);
    if (gain === null) { unrealized = null; break; }
    unrealized += gain;
  }
  const equity = unrealized === null ? null : w.cash + reserved + unrealized;
  const marginLevel = equity === null || !reserved ? null : equity / reserved * 100;
  return {
    cash: w.cash,
    available: w.cash,
    balance: w.cash + reserved,
    reserved,
    unrealized,
    equity,
    usedMargin: reserved,
    freeMargin: equity === null ? null : equity - reserved,
    marginLevel,
    marginWarning: marginLevel !== null && marginLevel <= marginWarningLevel && w.positions.some(leveraged),
  };
}

export function summary(w: Wallet, quotes?: Record<string, number>) {
  return {
    ...valuation(w, quotes),
    realized: w.history.reduce((s, p) => s + (p.pnl || 0), 0),
  };
}

/** The versioned practice ticket uses all current marks. Unit-only callers
 * are fixed 1:1 exercises whose rules and previously saved logs stay intact. */
export function validateOrder(
  w: Wallet,
  asset: Asset,
  direction: Direction,
  quantity: number,
  stopLoss?: number,
  takeProfit?: number,
  settings?: PracticeOrder,
) {
  if (!Number.isFinite(asset.price) || asset.price <= 0)
    throw new Error('A valid simulated quote is required.');
  if (!assets.some(item => item.symbol === asset.symbol)) throw new Error('Unknown practice market.');
  if (direction !== 'buy' && direction !== 'sell') throw new Error('Select buy or sell.');
  if (!Number.isFinite(quantity) || quantity <= 0)
    throw new Error("Enter a quantity greater than zero.");
  if (settings) {
    if (lotQuantity(asset.symbol, settings.lots) !== quantity)
      throw new Error('Check the lot minimum and step.');
    if (!contractFor(asset.symbol).leverages.includes(settings.leverage))
      throw new Error('Select a supported leverage.');
    if (typeof settings.automaticExits !== 'boolean' || (settings.automaticExits && stopLoss === undefined && takeProfit === undefined))
      throw new Error('Add a stop or target for automatic exits.');
  }
  const cost = orderCost(asset, quantity, settings?.leverage);
  if (!Number.isFinite(cost.required) || cost.fee <= 0 || !Number.isFinite(w.cash) || w.cash - cost.required === w.cash)
    throw new Error('Enter a trade size within the supported range.');
  const funds = settings ? valuation(w, settings.quotes).freeMargin : w.cash;
  if (funds === null || !Number.isFinite(funds))
    throw new Error('Current prices are required for all open positions.');
  if (exceedsBudget(cost.required, funds))
    throw new Error(settings ? 'Insufficient free margin. Reduce the lot size.' : 'Insufficient virtual funds. Reduce your quantity.');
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
  options?: FillOptions | (FillOptions & PracticeOrder),
): Wallet {
  const settings = options && 'lots' in options ? options : undefined;
  if (!settings && options && ('leverage' in options || 'automaticExits' in options))
    throw new Error('Check the lot minimum and step.');
  const { fee, required, margin } = validateOrder(w, asset, direction, quantity, stopLoss, takeProfit, settings);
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
    ...(settings ? { contractVersion: 1, lots: settings.lots, leverage: settings.leverage,
      entryMargin: margin, automaticExits: settings.automaticExits } : {}),
    ...(plan ? { entryPlan: { reason: plan.reason.trim(), plannedExit: plan.plannedExit.trim(), lossLimit: plan.lossLimit, quantity } } : {}),
  };
  // Positive unrealized P&L can support margin above cash. Clamping cash
  // here would create money when those positions are subsequently closed.
  return { ...w, cash: settings ? w.cash - required : Math.max(0, w.cash - required), positions: [p, ...w.positions] };
}
export function closePosition(w: Wallet, id: string, quote?: number): Wallet {
  const p = w.positions.find((p) => p.id === id);
  if (!p) throw new Error("Position already closed.");
  // If a tap coincides with a trigger, the observed stop or target wins.
  const trigger = quote === undefined ? undefined : automaticReason(p, quote);
  return settle(w, p, quote, trigger ?? 'manual', new Date().toISOString());
}

function settle(w: Wallet, p: Position, quote: number | undefined, reason: ExitReason, closed: string): Wallet {
  if (p.pricingSource === 'moving-demo-v1' && (!Number.isFinite(quote) || quote! <= 0))
    throw new Error('A current simulated quote is required to close this position.');
  const asset = assets.find((a) => a.symbol === p.symbol)!;
  const exit = p.pricingSource === 'moving-demo-v1' ? quote! : asset.price;
  const { gross, net, exitFee } = exitBreakdown(p, exit);
  const cash = w.cash + reservedMargin(p) + gross - exitFee;
  if (!Number.isFinite(cash)) throw new Error('The simulated balance is out of range.');
  return {
    cash,
    positions: w.positions.filter(position => position.id !== p.id),
    history: [
      { ...p, exit, exitFee, closed, pnl: net, ...(p.contractVersion ? { exitReason: reason } : {}) },
      ...w.history,
    ],
  };
}

export function automaticReason(p: Position, price: number) {
  if (p.contractVersion !== 1 || !p.automaticExits || !Number.isFinite(price) || price <= 0) return;
  const buy = p.direction === 'buy';
  if (p.stopLoss !== undefined && (buy ? price <= p.stopLoss : price >= p.stopLoss)) return 'stop-loss';
  if (p.takeProfit !== undefined && (buy ? price >= p.takeProfit : price <= p.takeProfit)) return 'take-profit';
}

/** One atomic wallet transition per observed quote. Stops fill at the mark,
 * including gaps. Margin liquidation requires complete equity. Positions
 * are prepended on entry, so reverse order is FIFO even on a clock change. */
export function settlePractice(wallet: Wallet, quotes: Record<string, number>, at = Date.now()): Wallet {
  if (!wallet.positions.some(p => p.automaticExits || leveraged(p))) return wallet;
  const closed = new Date(at).toISOString();
  let next = wallet;
  for (let i = wallet.positions.length - 1; i >= 0; i--) {
    const position = wallet.positions[i];
    const mark = quotes[position.symbol];
    const reason = automaticReason(position, mark);
    if (reason) next = settle(next, position, mark, reason, closed);
  }
  const remaining = next.positions;
  for (let i = remaining.length - 1; i >= 0; i--) {
    const position = remaining[i];
    if (!leveraged(position)) continue;
    const { marginLevel } = valuation(next, quotes);
    if (marginLevel === null || marginLevel > stopOutLevel) break;
    next = settle(next, position, quotes[position.symbol], 'stop-out', closed);
  }
  return next;
}
