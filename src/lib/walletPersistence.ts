import { assets, usdNotional } from './market';
import { automaticReason, exitBreakdown, orderCost, type Position, type Wallet } from './simulator';
import { contractFor, lotQuantity } from './contracts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const timestamp = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));

function validContract(p: Position, closed: boolean) {
  if (p.contractVersion === undefined) {
    // No inference from the old target fields. Legacy positions never opt in.
    return p.lots === undefined && p.leverage === undefined && p.entryMargin === undefined
      && p.automaticExits === undefined && p.exitReason === undefined;
  }
  if (p.contractVersion !== 1 || p.pricingSource !== 'moving-demo-v1' ||
    !positive(p.lots) || !positive(p.leverage) || !positive(p.entryMargin) ||
    !contractFor(p.symbol).leverages.includes(p.leverage) || typeof p.automaticExits !== 'boolean' ||
    (p.automaticExits && p.stopLoss === undefined && p.takeProfit === undefined) ||
    (p.stopLoss !== undefined && (p.direction === 'buy' ? p.stopLoss >= p.entry : p.stopLoss <= p.entry)) ||
    (p.takeProfit !== undefined && (p.direction === 'buy' ? p.takeProfit <= p.entry : p.takeProfit >= p.entry))) return false;
  try {
    if (p.quantity !== lotQuantity(p.symbol, p.lots)) return false;
    const asset = assets.find(a => a.symbol === p.symbol)!;
    const { margin, fee } = orderCost({ ...asset, price: p.entry }, p.quantity, p.leverage);
    if (p.entryMargin !== margin || p.fee !== fee || fee <= 0) return false;
    if (!closed) return p.exitReason === undefined;
    if (!positive(p.exit) || !positive(p.exitFee)) return false;
    const trigger = automaticReason(p, p.exit);
    if (trigger ? p.exitReason !== trigger : p.exitReason !== 'manual' && !(p.exitReason === 'stop-out' && p.leverage > 1)) return false;
    const { exitFee, net } = exitBreakdown(p, p.exit);
    return p.exitFee === exitFee && p.pnl === net;
  } catch { return false; }
}

/** Validate saved trades before portfolio arithmetic or date formatting uses them. */
function isSavedPosition(value: unknown, closed: boolean): value is Position {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim()
    || !assets.some(asset => asset.symbol === value.symbol)
    || (value.direction !== 'buy' && value.direction !== 'sell')
    || !positive(value.quantity) || !positive(value.entry)
    || typeof value.fee !== 'number' || !Number.isFinite(value.fee) || value.fee < 0
    || (value.exitFee !== undefined && (!closed || typeof value.exitFee !== 'number'
      || !Number.isFinite(value.exitFee) || value.exitFee < 0))
    || !timestamp(value.opened)
    || (value.pricingSource !== undefined && value.pricingSource !== 'moving-demo-v1')
    || (value.stopLoss !== undefined && !positive(value.stopLoss))
    || (value.takeProfit !== undefined && !positive(value.takeProfit))
    || (value.exit !== undefined && !positive(value.exit))) return false;
  const plan = value.entryPlan;
  if (plan !== undefined && (!isRecord(plan) || plan.quantity !== value.quantity
    || typeof plan.reason !== 'string' || plan.reason.length > 280
    || typeof plan.plannedExit !== 'string' || plan.plannedExit.length > 280
    || (plan.lossLimit !== undefined && !positive(plan.lossLimit)))) return false;
  const journal = value.journal;
  if (journal !== undefined && (!closed || !isRecord(journal) || !timestamp(journal.reviewedAt)
    || typeof journal.answer !== 'string' || !['yes', 'changed', 'none', 'skip'].includes(journal.answer)
    || typeof journal.note !== 'string' || journal.note.length > 1000
    || (journal.emotion !== undefined && (typeof journal.emotion !== 'string' || journal.emotion.length > 40)))) return false;
  if (closed) {
    if (!timestamp(value.closed) || typeof value.pnl !== 'number' || !Number.isFinite(value.pnl)) return false;
  } else if (value.closed !== undefined || value.pnl !== undefined || value.exit !== undefined) return false;
  const asset = assets.find(asset => asset.symbol === value.symbol)!;
  // A finite dollar collateral alone does not rule out an overflowing FX gain.
  return validContract(value as Position, closed)
    && positive(usdNotional({ ...asset, price: value.entry }, value.quantity))
    && Number.isFinite(value.quantity * Math.max(value.entry, asset.price * 1.5));
}

export function isSavedWallet(value: unknown): value is Wallet {
  if (!isRecord(value) || typeof value.cash !== 'number' || !Number.isFinite(value.cash)
    || !Array.isArray(value.positions) || !Array.isArray(value.history)
    || !value.positions.every(position => isSavedPosition(position, false))
    || !value.history.every(position => isSavedPosition(position, true))) return false;
  const positions = value.positions as Position[];
  const history = value.history as Position[];
  const ids = [...positions, ...history].map(position => position.id);
  const reserved = positions.reduce((sum, position) => {
    if (position.entryMargin !== undefined) return sum + position.entryMargin;
    const asset = assets.find(asset => asset.symbol === position.symbol)!;
    return sum + usdNotional({ ...asset, price: position.entry }, position.quantity);
  }, 0);
  const realized = history.reduce((sum, position) => sum + position.pnl!, 0);
  return new Set(ids).size === ids.length && Number.isFinite(reserved)
    && Number.isFinite(value.cash + reserved) && Number.isFinite(realized);
}
