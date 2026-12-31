import type { Asset } from './market';
import { contractFor, lotQuantity } from './contracts';
import { exceedsBudget, exitBreakdown, orderCost, type Direction } from './simulator';

export function formatRisk(percent: number | null) {
  if (percent === null || !Number.isFinite(percent) || percent < 0) return '—';
  if (percent > 0 && percent < 0.01) return '<0.01%';
  return percent.toFixed(2) + '%';
}

export type OrderRisk = { amount: number; percent: number; band: 'green' | 'amber' | 'red' } | { reason: string };

/** Loss at the specified mark as a fraction of pre-order equity, including both fees. */
export function estimateOrderRisk(asset: Asset, direction: Direction, quantity: number, stop: number | undefined, equity: number | null): OrderRisk {
  if (!Number.isFinite(quantity) || quantity <= 0) return { reason: 'Enter a size to estimate risk' };
  if (stop === undefined) return { reason: 'Add a stop target to estimate risk' };
  if (!Number.isFinite(asset.price) || asset.price <= 0) return { reason: 'Waiting for a valid quote' };
  if (!Number.isFinite(stop) || stop <= 0 || (direction === 'buy' ? stop >= asset.price : stop <= asset.price)) return { reason: 'Stop target must be on the loss side' };
  if (equity === null) return { reason: 'Price unavailable · equity unknown' };
  if (!Number.isFinite(equity) || equity <= 0) return { reason: 'No positive virtual equity' };
  try {
    const { fee } = orderCost(asset, quantity);
    const { net } = exitBreakdown({ symbol: asset.symbol, direction, quantity, entry: asset.price, fee }, stop);
    const amount = -net;
    const percent = amount / equity * 100;
    if (Number.isFinite(percent) && percent > 0)
      return { amount, percent, band: percent <= 1 ? 'green' : percent <= 2 ? 'amber' : 'red' };
  } catch {
    // Partial inputs can temporarily exceed the numeric range of the simulator.
  }
  return { reason: 'Risk estimate unavailable' };
}

export type PositionSize = { reason: string } | {
  lots: number; quantity: number; margin: number; fee: number; risk: number; stop: number;
};

/** Distance is in quote-price units, budget is in USD. This is an estimate
 * at the requested stop, not a cap on the loss if a simulated quote gaps. */
export function calculatePositionSize(asset: Asset, direction: Direction, riskBudget: number, stopDistance: number,
  leverage: number, freeMargin: number | null): PositionSize {
  if (!Number.isFinite(asset.price) || asset.price <= 0) return { reason: 'Waiting for a valid quote' };
  if (direction !== 'buy' && direction !== 'sell') return { reason: 'Select buy or sell.' };
  if (!Number.isFinite(riskBudget) || riskBudget <= 0 || !Number.isFinite(stopDistance) || stopDistance <= 0)
    return { reason: 'Enter a positive risk budget and stop distance.' };
  const stop = direction === 'buy' ? asset.price - stopDistance : asset.price + stopDistance;
  if (!Number.isFinite(stop) || stop <= 0 || stop === asset.price)
    return { reason: 'The stop is outside the price range.' };
  if (freeMargin === null || !Number.isFinite(freeMargin))
    return { reason: 'Current prices are required for all open positions.' };
  const { step, leverages, unitsPerLot } = contractFor(asset.symbol);
  if (!leverages.includes(leverage)) return { reason: 'Select a supported leverage.' };
  const forSteps = (count: number) => {
    const lots = count / (1 / step);
    const quantity = lotQuantity(asset.symbol, lots);
    const { margin, fee } = orderCost(asset, quantity, leverage);
    const risk = -exitBreakdown({ symbol: asset.symbol, direction, entry: asset.price, quantity, fee }, stop).net;
    return { lots, quantity, margin, fee, risk, stop };
  };
  try {
    const minimum = forSteps(1);
    const exceedsRisk = (size: typeof minimum) => exceedsBudget(size.risk, riskBudget, size.margin * leverage);
    if (exceedsRisk(minimum)) return { reason: 'Minimum lot exceeds your risk budget.' };
    if (exceedsBudget(minimum.margin + minimum.fee, freeMargin)) return { reason: 'Not enough free margin for the minimum lot.' };
    // Each step is linear, including USD/JPY conversion at this stop.
    // Recheck against actual order arithmetic near floating-point boundaries.
    const limit = Math.min(riskBudget / minimum.risk, freeMargin / (minimum.margin + minimum.fee));
    if (!Number.isSafeInteger(Math.floor(limit)) || limit * step * unitsPerLot > Number.MAX_SAFE_INTEGER)
      return { reason: 'Enter a trade size within the supported range.' };
    let count = Math.ceil(limit);
    while (count > 1) {
      const size = forSteps(count);
      if (!exceedsRisk(size) && !exceedsBudget(size.margin + size.fee, freeMargin)) return size;
      count--;
    }
    return minimum;
  } catch {
    return { reason: 'Risk estimate unavailable' };
  }
}
