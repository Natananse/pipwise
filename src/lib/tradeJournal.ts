import { money } from './market';
import { pnl, type Position, type Reflection } from './simulator';
import type { TradeFacts } from './tradeCoach';

export const reflectionLabels: Record<Reflection['answer'], string> = {
  yes: 'Yes', changed: 'I changed it', none: 'I had no plan', skip: 'Skip',
};
export const journalFilters = ['All', 'Missing', 'Skipped', 'Kept plan', 'Changed plan', 'No plan', 'Fees reversed gain', 'Over limit'] as const;
export type JournalFilter = typeof journalFilters[number];

export function tradeNumbers(position: Position) {
  const { exit, closed, pnl: net, fee, exitFee } = position;
  if (!closed || net === undefined || !Number.isFinite(net)) throw new Error('Choose a closed trade.');
  let gross: number | null = null;
  if (exit !== undefined) {
    try { gross = pnl(position, exit); } catch { /* Unusable historical mark. Preserve the recorded net result. */ }
  }
  const fees = exitFee === undefined ? null : fee + exitFee;
  const consistent = gross !== null && fees !== null && Number.isFinite(fees)
    && Math.abs(gross - fees - net) <= 1e-10 * Math.max(Math.abs(gross), fees, Math.abs(net));
  const feeReversal = consistent && gross! > 0 && net < 0;
  const limit = position.entryPlan?.lossLimit;
  const duration = Date.parse(closed) - Date.parse(position.opened);
  return {
    gross, fees, net, consistent, feeReversal, overLimit: limit !== undefined && -net > limit,
    seconds: Number.isFinite(duration) && duration >= 0 ? Math.floor(duration / 1000) : null,
  };
}

const exercise = (number: number, label: string) => ({ label, number });
const feeExercise = exercise(67, 'Try the two-pip fee challenge');
const planExercise = exercise(74, 'Compare your plan with the actual exit');
const lossExercise = exercise(73, 'Practice a manual exit');

export function tradeExplanation(position: Position) {
  const values = tradeNumbers(position);
  const { gross, fees, net, consistent, feeReversal, overLimit } = values;
  const facts: TradeFacts | null = consistent && gross !== null && fees !== null && fees > 0 ? {
    result: net === 0 ? 'break-even' : feeReversal ? 'fees-reversed-gain'
      : net > 0 ? 'gain-after-fees' : gross === 0 ? 'fees-only' : 'loss-before-fees',
    side: position.direction,
  } : null;
  const movement = gross === null ? 'The gross result is unavailable for this older trade.'
    : gross === 0 ? 'The price did not change.'
    : 'The price move ' + (gross > 0 ? 'earned ' : 'lost ') + money(Math.abs(gross)) + ' before fees.';
  const outcome = net === 0 ? 'break-even' : 'a ' + money(Math.abs(net)) + (net < 0 ? ' loss' : ' gain');
  const impact = consistent
    ? 'Fees totaled ' + money(fees) + ', so the final result was ' + outcome + '.'
    : 'The recorded net result was ' + outcome + '. The available records cannot confirm the full breakdown.';
  const next = feeReversal || (gross === 0 && net < 0) ? feeExercise
    : overLimit ? lossExercise : position.journal?.answer === 'changed' || position.journal?.answer === 'none' ? planExercise
    : position.symbol === 'USD/JPY' && position.direction === 'sell' ? exercise(72, 'Convert a short trade into dollars')
    : exercise(70, 'Reconcile a closed result');
  return { ...values, facts, movement, impact, next };
}

export function filterJournal(history: Position[], search: string, filter: JournalFilter) {
  const query = search.trim().toLowerCase();
  return history.filter(position => {
    const { entryPlan, journal } = position;
    if (query && ![position.symbol, position.direction, entryPlan?.reason, entryPlan?.plannedExit, journal?.note, journal?.emotion]
      .some(value => value?.toLowerCase().includes(query))) return false;
    switch (filter) {
      case 'Missing': return !journal;
      case 'Skipped': return journal?.answer === 'skip';
      case 'Kept plan': return journal?.answer === 'yes';
      case 'Changed plan': return journal?.answer === 'changed';
      case 'No plan': return journal?.answer === 'none';
      case 'Fees reversed gain': return tradeNumbers(position).feeReversal;
      case 'Over limit': return tradeNumbers(position).overLimit;
      default: return true;
    }
  });
}

/** Rolling seven days, inclusive through now and excluding future timestamps. */
export function weeklyReview(history: Position[], now = Date.now()) {
  let count = 0, net = 0, cost = 0, unknownFees = 0;
  let missing = 0, skipped = 0, kept = 0, changed = 0, none = 0;
  let feeReversals = 0, exceeded = 0, limits = 0, reconciled = 0;
  for (const position of history) {
    const time = Date.parse(position.closed ?? '');
    if (!Number.isFinite(time) || time > now || time <= now - 7 * 86400000) continue;
    const values = tradeNumbers(position);
    count++;
    net += values.net;
    if (values.fees === null) unknownFees++;
    else cost += values.fees;
    if (values.consistent) reconciled++;
    if (position.entryPlan?.lossLimit !== undefined) limits++;
    if (values.feeReversal) feeReversals++;
    if (values.overLimit) exceeded++;
    switch (position.journal?.answer) {
      case 'yes': kept++; break;
      case 'changed': changed++; break;
      case 'none': none++; break;
      case 'skip': skipped++; break;
      default: missing++;
    }
  }
  const answered = kept + changed + none;
  const next = !count ? null : feeReversals ? feeExercise : exceeded ? lossExercise : changed || none || missing ? planExercise
    : exercise(75, 'Review a series of trades');
  return {
    count, net, fees: unknownFees ? null : cost, unknownFees, missing, skipped, answered,
    kept, changed, none, adherence: answered ? kept / answered * 100 : null, feeReversals, exceeded, limits, reconciled, next,
  };
}
