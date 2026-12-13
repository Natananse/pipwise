import type { Asset } from './market';
import { exitBreakdown, orderCost, type Direction } from './simulator';

export function formatRisk(percent: number | null) {
  if (percent === null || !Number.isFinite(percent) || percent < 0) return '—';
  if (percent > 0 && percent < 0.01) return '<0.01%';
  return percent.toFixed(2) + '%';
}

export type OrderRisk = { amount: number; percent: number; band: 'green' | 'amber' | 'red' } | { reason: string };

/** Loss at a manual exit as a fraction of pre-order equity, including both fees. */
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
