import { money } from './market';
import { exitBreakdown, pnl, type Position, type Reflection } from './simulator';
import type { TradeFacts } from './tradeCoach';

export const reflectionLabels: Record<Reflection['answer'], string> = {
  yes: 'Yes', changed: 'I changed it', none: 'I had no plan', skip: 'Skip',
};
export const journalFilters = ['All', 'Missing', 'Skipped', 'Kept plan', 'Changed plan', 'No plan', 'Fees reversed gain', 'Over limit', 'Beyond stop'] as const;
export type JournalFilter = typeof journalFilters[number];
export const journalFiltersAm: Record<JournalFilter, string> = {
  All: 'ሁሉም', Missing: 'ያልተመዘገበ', Skipped: 'የተዘለለ', 'Kept plan': 'ዕቅዱን ተከትያለሁ', 'Changed plan': 'ዕቅዱን ቀይሬያለሁ',
  'No plan': 'ዕቅድ አልነበረኝም', 'Fees reversed gain': 'በክፍያ ወደ ኪሳራ የተለወጠ ትርፍ', 'Over limit': 'ከኪሳራ ገደብ በላይ', 'Beyond stop': 'ከታቀደው ዋጋ አልፎ የተዘጋ',
};
export const emotions: Record<string, string> = {
  Calm: 'የተረጋጋሁ', Curious: 'ለማወቅ የጓጓሁ', Unsure: 'የተጠራጠርኩ', Rushed: 'የተቻኮልኩ', Frustrated: 'ተስፋ የቆረጥኩ',
};
export const emotionAm = (key: string) => Object.prototype.hasOwnProperty.call(emotions, key) ? emotions[key] : key;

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
  const stop = position.stopLoss;
  // An exit price shows where the trade ended, never the path it took.
  const beyondStop = exit === undefined || stop === undefined ? null
    : position.direction === 'buy' ? exit < stop : exit > stop;
  const duration = Date.parse(closed) - Date.parse(position.opened);
  return {
    gross, fees, net, consistent, feeReversal, beyondStop, overLimit: limit !== undefined && -net > limit,
    seconds: Number.isFinite(duration) && duration >= 0 ? Math.floor(duration / 1000) : null,
  };
}

const exercise = (number: number, label: string) => ({ label, number });
const feeExercise = exercise(67, 'Try the two-pip fee challenge');
const planExercise = exercise(74, 'Compare your plan with the actual exit');
const lossExercise = exercise(73, 'Practice a manual exit');

export function tradeExplanation(position: Position, am = false) {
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
    : overLimit || values.beyondStop ? lossExercise : position.journal?.answer === 'changed' || position.journal?.answer === 'none' ? planExercise
    : position.symbol === 'USD/JPY' && position.direction === 'sell' ? exercise(72, 'Convert a short trade into dollars')
    : exercise(70, 'Reconcile a closed result');
  const movementAm = gross === null ? 'የዚህ የቆየ ግብይት ውጤት ከክፍያ በፊት አልተመዘገበም።'
    : gross === 0 ? 'ዋጋው አልተቀየረም።' : `ከክፍያ በፊት ${money(Math.abs(gross))} ${gross > 0 ? 'ትርፍ' : 'ኪሳራ'} ነበር።`;
  const impactAm = consistent ? `ጠቅላላ ክፍያው ${money(fees)} ነው። የተጣራ ውጤቱ ${money(net)} ነው።`
    : `የተመዘገበው የተጣራ ውጤት ${money(net)} ነው። ሙሉ ስሌቱን ለማረጋገጥ በቂ መረጃ የለም።`;
  return { ...values, facts, movement: am ? movementAm : movement, impact: am ? impactAm : impact, next };
}

export type JournalScope = { market?: string; emotion?: string; days?: 7 | 30 };
export const weekMs = 7 * 86400000;
function closedIn(position: Position, now: number, span: number) {
  const time = Date.parse(position.closed ?? '');
  return time <= now && time > now - span;
}
export function filterJournal(history: Position[], search: string, filter: JournalFilter, scope: JournalScope = {}, now = Date.now()) {
  const query = search.trim().toLowerCase();
  return history.filter(position => {
    const { entryPlan, journal } = position;
    if (scope.days && !closedIn(position, now, scope.days * 86400000)) return false;
    if (scope.market && scope.market !== position.symbol) return false;
    if (scope.emotion && scope.emotion !== journal?.emotion) return false;
    if (query && ![position.symbol, position.symbol.replace('/', ''), position.direction, position.direction === 'buy' ? 'ግዢ' : 'ሽያጭ',
      entryPlan?.reason, entryPlan?.plannedExit, journal?.note, journal?.emotion, journal?.emotion && emotionAm(journal.emotion)]
      .some(value => value?.toLowerCase().includes(query))) return false;
    switch (filter) {
      case 'Missing': return !journal;
      case 'Skipped': return journal?.answer === 'skip';
      case 'Kept plan': return journal?.answer === 'yes';
      case 'Changed plan': return journal?.answer === 'changed';
      case 'No plan': return journal?.answer === 'none';
      case 'Fees reversed gain': return tradeNumbers(position).feeReversal;
      case 'Over limit': return tradeNumbers(position).overLimit;
      case 'Beyond stop': return tradeNumbers(position).beyondStop === true;
      default: return true;
    }
  });
}

/** Rolling seven days, inclusive through now and excluding future timestamps. */
export function weeklyReview(history: Position[], now = Date.now()) {
  let count = 0, net = 0, cost = 0, unknownFees = 0;
  let missing = 0, skipped = 0, kept = 0, changed = 0, none = 0;
  let feeReversals = 0, exceeded = 0, limits = 0, reconciled = 0;
  let wins = 0, losses = 0, stops = 0, beyondStops = 0;
  const marketCounts = new Map<string, number>();
  for (const position of history) {
    if (!closedIn(position, now, weekMs)) continue;
    const values = tradeNumbers(position);
    count++;
    net += values.net;
    if (values.net > 0) wins++;
    if (values.net < 0) losses++;
    marketCounts.set(position.symbol, (marketCounts.get(position.symbol) ?? 0) + 1);
    if (values.beyondStop !== null) stops++;
    if (values.beyondStop) beyondStops++;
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
  const next = !count ? null : feeReversals ? feeExercise : exceeded || beyondStops ? lossExercise : changed || none || missing ? planExercise
    : exercise(75, 'Review a series of trades');
  const markets = Array.from(marketCounts, ([symbol, count]) => ({ symbol, count }))
    .sort((left, right) => right.count - left.count || left.symbol.localeCompare(right.symbol));
  return {
    count, net, fees: unknownFees ? null : cost, unknownFees, missing, skipped, answered,
    wins, losses, flat: count - wins - losses, winRate: count ? wins / count * 100 : null,
    lossRate: count ? losses / count * 100 : null, average: count ? net / count : null, markets, stops, beyondStops,
    kept, changed, none, adherence: answered ? kept / answered * 100 : null, feeReversals, exceeded, limits, reconciled, next,
  };
}

/** Compare adjacent, non-overlapping 168-hour windows. A blank week is not a zero return. */
export function compareWeeks(history: Position[], now = Date.now()) {
  const current = weeklyReview(history, now);
  const previous = weeklyReview(history, now - weekMs);
  const difference = (a: number | null, b: number | null) =>
    current.count && previous.count && a !== null && b !== null ? a - b : null;
  const focus: JournalFilter = current.exceeded ? 'Over limit' : current.beyondStops ? 'Beyond stop'
    : current.feeReversals ? 'Fees reversed gain' : current.changed ? 'Changed plan'
    : current.none ? 'No plan' : current.missing ? 'Missing' : 'All';
  const next = current.exceeded || current.beyondStops ? lossExercise : current.next;
  return {
    current, previous, focus, next,
    netChange: difference(current.net, previous.net),
    averageChange: difference(current.average, previous.average),
    feesChange: difference(current.fees, previous.fees),
    winRateChange: difference(current.winRate, previous.winRate),
  };
}

/** A single wake-up when a saved close changes window. Never schedule a tick per quote. */
export function nextJournalChange(history: Position[], now: number) {
  let next = Infinity;
  for (const position of history) {
    const closed = Date.parse(position.closed ?? '');
    for (const offset of [0, weekMs, weekMs * 2, 30 * 86400000]) {
      const boundary = closed + offset;
      if (boundary > now) next = Math.min(next, boundary);
    }
  }
  return next;
}

/** These answers stay on the device. The connected coach can choose only the question. */
export function localStudyAnswers(position: Position, am = false) {
  const { consistent, gross, fees, net } = tradeNumbers(position);
  if (!consistent) return null;
  const samePrice = exitBreakdown(position, position.entry).net;
  const first = position.direction === 'buy' ? position.exit : position.entry;
  const last = position.direction === 'buy' ? position.entry : position.exit;
  const calculation = `(${first} − ${last}) × ${position.quantity}${position.symbol === 'USD/JPY' ? ' ÷ ' + position.exit : ''}`;
  return {
    direction: am ? `ከክፍያ በፊት ${calculation} ≈ ${money(gross)}።` : `${calculation} ≈ ${money(gross)} before fees.`,
    fees: am ? `ከዋጋው ለውጥ ${money(gross)} ላይ ሁለቱን ክፍያዎች ${money(fees)} ሲቀንሱ ${money(net)} ይቀራል።`
      : `Both fees total ${money(fees)}. Subtract them from ${money(gross)} to get ${money(net)} net.`,
    flat: am ? `በመክፈቻው ዋጋ ቢዘጉ ውጤቱ ${money(samePrice)} ይሆናል። ሁለቱም ክፍያዎች ይከፈላሉ።`
      : `Closing at the entry price would leave ${money(samePrice)} net. Both fees still apply in this simulation.`,
    size: am ? `በተመሳሳይ ዋጋዎች መጠኑ ግማሽ ቢሆን ክፍያዎቹም ግማሽ ይሆናሉ። የተጣራ ውጤት ${money(net / 2)}።`
      : `At the same prices, half the quantity halves both fees and the price effect. The net result would be ${money(net / 2)}.`,
  };
}
