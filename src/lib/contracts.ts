/** PipWise simulation conventions, version 1. Quantity is in underlying
 * units and includes the entire USD-per-point multiplier for index lots.
 * Keep this version available when introducing other contract sizes. */
export type VirtualContract = Readonly<{
  unitsPerLot: number;
  unit: string;
  minLots: number;
  step: number;
  leverages: readonly number[];
}>;

const factors = [1, 2, 5, 10, 20, 30] as const;
function contract(unitsPerLot: number, unit: string, step: number, limit: number): VirtualContract {
  return Object.freeze({ unitsPerLot, unit, minLots: step, step, leverages: Object.freeze(factors.filter(n => n <= limit)) });
}

const contracts = new Map([
  ['EUR/USD', contract(100000, 'EUR', 0.01, 30)],
  ['GBP/USD', contract(100000, 'GBP', 0.01, 30)],
  ['USD/JPY', contract(100000, 'USD', 0.01, 30)],
  ['BTC/USD', contract(1, 'BTC', 0.01, 2)],
  ['XAU/USD', contract(100, 'troy oz', 0.01, 20)],
  ['WTI/USD', contract(100, 'barrels', 0.01, 10)],
  ['SPX/USD', contract(1, 'USD per point', 0.1, 5)],
]);

export function contractFor(symbol: string): VirtualContract {
  const value = contracts.get(symbol);
  if (!value) throw new Error('Unknown practice market.');
  return value;
}

/** Validate the decimal grid before converting. Dividing by the number
 * of steps per lot avoids a 0.29 FX lot turning into 28999.999... units. */
export function lotQuantity(symbol: string, lots: number): number {
  const { unitsPerLot, step, minLots } = contractFor(symbol);
  const scale = 1 / step;
  const steps = Math.round(lots * scale);
  if (!Number.isSafeInteger(steps) || lots < minLots || steps / scale !== lots)
    throw new Error('Check the lot minimum and step.');
  const quantity = unitsPerLot >= scale ? steps * (unitsPerLot / scale) : steps / (scale / unitsPerLot);
  if (quantity > Number.MAX_SAFE_INTEGER) throw new Error('Enter a trade size within the supported range.');
  return quantity;
}

/** Historical quantities are never snapped to the new order grid. */
export function lotSize(symbol: string, quantity: number): number {
  return quantity / contractFor(symbol).unitsPerLot;
}
