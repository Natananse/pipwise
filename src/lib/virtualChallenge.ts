import type { DemoSnapshot } from './demoMarket';
import { assets } from './market';
import { closePosition, exitBreakdown, openOrder, orderCost, summary, type Direction, type Wallet } from './simulator';
import { isSavedWallet } from './walletPersistence';

export const challengeTitle = 'Virtual challenge • No real funding';
export const challengeBalances = [5000, 10000, 100000];
export type ChallengeRules = Readonly<{ start: number; target: number; daily: number; maximum: number }>;
export const exampleRules: ChallengeRules = Object.freeze({ start: 10000, target: 8, daily: 5, maximum: 10 });
export type ChallengeQuote = { at: number; originAt: number; sourceTime: number; prices: Record<string, number> };
type Mark = { at: number; equity: number };
type Day = { day: number; start: number; last: Mark; skipped: number };
type Breach = Mark & { daily: number | null; overall: number | null };
export type ChallengeRun = {
  id: string; rules: ChallengeRules; created: number; wallet: Wallet; sequence: number;
  status: 'active' | 'failed' | 'passed'; breach?: Breach; suspended?: string; unverifiedEvents?: number;
  days: Day[]; latest: ChallengeQuote & { equity: number }; marks: Mark[];
  gaps: number; lastGap?: { from: number; to: number };
};
export type ChallengeAction = { account: string; sequence: number } & (
  { kind: 'open'; symbol: string; direction: Direction; quantity: number } | { kind: 'close'; id: string }
);

const dayMs = 86400000;
const utcDay = (time: number) => Math.floor(time / dayMs) * dayMs;
const validTime = (time: number) => Number.isSafeInteger(time) && time >= 0 && time <= 8640000000000000;
const equalMoney = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b)
  && Math.abs(a - b) <= Math.max(1, Math.abs(a), Math.abs(b)) * Number.EPSILON * 16;
export const validChallengeId = (id: string) => typeof id === 'string' && /^vc-[0-9]+-[0-9a-z]+$/.test(id)
  && validTime(Number(id.split('-')[1]));

export function validRules(rules: ChallengeRules) {
  return !!rules && challengeBalances.includes(rules.start) && [rules.target, rules.daily, rules.maximum].every(n =>
    Number.isFinite(n) && n >= 0.01 && n <= 100 && Number(n.toFixed(2)) === n);
}

export function challengeLevels(rules: ChallengeRules, dayStart: number) {
  return {
    daily: dayStart - rules.start * rules.daily / 100,
    overall: rules.start - rules.start * rules.maximum / 100,
    target: rules.start + rules.start * rules.target / 100,
  };
}

export function challengeQuote(snapshot: DemoSnapshot, at = Date.now()): ChallengeQuote {
  const prices: Record<string, number> = {};
  for (const a of assets) {
    const q = snapshot.quotes[a.symbol];
    if (q?.symbol === a.symbol && q.asOf === snapshot.asOf && q.source === 'PipWise simulated market') prices[a.symbol] = q.price;
  }
  return { at, originAt: snapshot.originAt, sourceTime: snapshot.asOf, prices };
}

function validQuote(quote: ChallengeQuote) {
  return !!quote && validTime(quote.at) && validTime(quote.originAt) && validTime(quote.sourceTime)
    && quote.originAt <= quote.sourceTime && assets.every(a => {
      // Apply the simulated stream's own restore limits before P&L arithmetic.
      const price = quote.prices?.[a.symbol];
      return Number.isFinite(price) && price >= a.price * 0.5 && price <= a.price * 1.5;
    });
}

export function startChallenge(rules: ChallengeRules, quote: ChallengeQuote): ChallengeRun {
  if (!validRules(rules)) throw new Error('Choose a balance and enter each percentage from 0.01 to 100 with up to two decimal places.');
  if (!validQuote(quote)) throw new Error('Wait for a complete simulated price snapshot.');
  const mark = { at: quote.at, equity: rules.start };
  return {
    id: 'vc-' + quote.at + '-' + (Math.random().toString(36).slice(2) || '0'), rules: Object.freeze({ ...rules }), created: quote.at,
    wallet: { cash: rules.start, positions: [], history: [] }, sequence: 0, status: 'active',
    days: [{ day: utcDay(quote.at), start: rules.start, last: mark, skipped: 0 }],
    latest: { ...quote, prices: { ...quote.prices }, equity: rules.start }, marks: [mark], gaps: 0,
  };
}

function breachedFloors(levels: ReturnType<typeof challengeLevels>, mark: Mark) {
  const daily = mark.equity < levels.daily || equalMoney(mark.equity, levels.daily) ? levels.daily : null;
  const overall = mark.equity < levels.overall || equalMoney(mark.equity, levels.overall) ? levels.overall : null;
  if (daily !== null || overall !== null) return { ...mark, daily, overall };
}

/** Compare at full precision. The epsilon only absorbs binary rounding of
 * algebraically equal values after the simulator returns reserved cash. */
export function challengeOutcome(rules: ChallengeRules, dayStart: number, mark: Mark, balance: number, open: number) {
  if (![dayStart, mark.equity, balance].every(Number.isFinite) || !Number.isSafeInteger(open) || open < 0)
    throw new Error('A verified account mark is required.');
  const levels = challengeLevels(rules, dayStart);
  const breach = breachedFloors(levels, mark);
  if (breach) return { status: 'failed' as const, breach };
  if (!open && (balance > levels.target || equalMoney(balance, levels.target))) return { status: 'passed' as const };
  return { status: 'active' as const };
}

function suspend(run: ChallengeRun, reason: string) {
  return run.suspended === reason ? run : { ...run, suspended: reason };
}

function evaluate(run: ChallengeRun, quote: ChallengeQuote, wallet: Wallet): ChallengeRun {
  const result = summary(wallet, quote.prices);
  if (result.equity === null || !Number.isFinite(result.equity)) return suspend(run, 'Price unavailable. Waiting for reliable equity.');
  const today = utcDay(quote.at);
  const previous = run.days[run.days.length - 1];
  const rolled = today !== previous.day;
  const changed = run.wallet !== wallet;
  const mark = { at: quote.at, equity: result.equity };
  const day = rolled ? { day: today, start: run.latest.equity, skipped: (today - previous.day) / dayMs - 1, last: mark } : { ...previous, last: mark };
  const days = [...(rolled ? run.days : run.days.slice(0, -1)), day];
  const outcome = challengeOutcome(run.rules, day.start, mark, result.balance, wallet.positions.length);
  const gap = !!run.suspended || (rolled && day.skipped > 0) || (run.wallet.positions.length > 0
    && (quote.at - run.latest.at > 5000 || quote.sourceTime - run.latest.sourceTime > 1000));
  const sample = changed || rolled || outcome.status !== 'active' || quote.at - run.marks[run.marks.length - 1].at >= 60000;
  return {
    ...run, wallet, ...outcome, suspended: undefined, sequence: run.sequence + Number(changed),
    latest: { ...quote, prices: { ...quote.prices }, equity: mark.equity }, days,
    marks: sample ? [...run.marks.slice(-63), mark] : run.marks,
    ...(gap ? { gaps: run.gaps + 1, lastGap: { from: run.latest.at, to: quote.at } } : {}),
  };
}

/** Never extrapolate an unseen price path. A fresh quote after UTC midnight
 * is evaluated against the final valid pre-midnight equity, including fees. */
export function markChallenge(run: ChallengeRun, quote: ChallengeQuote): ChallengeRun {
  if (run.status !== 'active' || run.unverifiedEvents) return run;
  if (!validQuote(quote)) return suspend(run, 'Price unavailable. Waiting for a complete simulated quote.');
  const last = run.latest;
  if (quote.at < last.at) return suspend(run, 'The device clock moved back. Waiting for the last verified time.');
  if (quote.originAt !== last.originAt) return suspend(run, 'The original price stream is unavailable. Restore it or archive this run.');
  if (quote.sourceTime < last.sourceTime || (quote.sourceTime === last.sourceTime && assets.some(a => quote.prices[a.symbol] !== last.prices[a.symbol])))
    return suspend(run, 'Quotes are behind or inconsistent. Waiting for a verified price update.');
  if (!run.suspended && utcDay(quote.at) === utcDay(last.at)) {
    if (quote.sourceTime === last.sourceTime) return run;
    // Flat equity is constant, but a review must never fill on an older or
    // conflicting snapshot after a more recent event reached another tab.
    if (!run.wallet.positions.length) {
      const day = run.days[run.days.length - 1];
      const latest = { ...quote, prices: { ...quote.prices }, equity: last.equity };
      return { ...run, latest, days: [...run.days.slice(0, -1), { ...day, last: { at: quote.at, equity: last.equity } }] };
    }
  }
  return evaluate(run, quote, run.wallet);
}

/** Evaluate the quote first. A manual close cannot erase a breach on that
 * very event. Sequence belongs to the reviewed ticket, independent of ticks. */
export function tradeChallenge(run: ChallengeRun, quote: ChallengeQuote, action: ChallengeAction): ChallengeRun {
  if (action.account !== run.id || run.status !== 'active') return run;
  const marked = markChallenge(run, quote);
  if (marked.status !== 'active' || marked.suspended || action.sequence !== marked.sequence) return marked;
  let wallet: Wallet;
  if (action.kind === 'open') {
    const asset = assets.find(item => item.symbol === action.symbol);
    if (!asset) throw new Error('Choose a challenge market.');
    wallet = openOrder(marked.wallet, { ...asset, price: quote.prices[asset.symbol] }, action.direction, action.quantity,
      undefined, undefined, { pricingSource: 'moving-demo-v1' });
    wallet.positions[0].opened = new Date(quote.at).toISOString();
  } else {
    const p = marked.wallet.positions.find(item => item.id === action.id);
    if (!p) return marked;
    wallet = closePosition(marked.wallet, p.id, quote.prices[p.symbol]);
    wallet.history[0].closed = new Date(quote.at).toISOString();
  }
  return evaluate(marked, quote, wallet);
}

export function challengeFees(wallet: Wallet) {
  return wallet.positions.reduce((sum, p) => sum + p.fee, 0) + wallet.history.reduce((sum, p) => sum + p.fee + p.exitFee!, 0);
}

/** Validate the ledger against the same independent cash and position facts
 * on restore. Incomplete evidence must never unlock trading or manufacture a pass. */
export function validChallenge(run: ChallengeRun): boolean {
  try {
    if (!validChallengeId(run.id) || !validRules(run.rules) || !validTime(run.created) || Number(run.id.split('-')[1]) !== run.created || !isSavedWallet(run.wallet)
      || !validQuote(run.latest) || !Number.isFinite(run.latest.equity) || run.created > run.latest.at
      || (run.suspended !== undefined && typeof run.suspended !== 'string') || !Number.isSafeInteger(run.gaps) || run.gaps < 0
      || (run.unverifiedEvents !== undefined && (!Number.isSafeInteger(run.unverifiedEvents) || run.unverifiedEvents <= 0
        || !run.suspended || run.status !== 'active' || !run.wallet.positions.length))
      || (run.gaps === 0 ? run.lastGap !== undefined : !run.lastGap || !validTime(run.lastGap.from) || !validTime(run.lastGap.to)
        || run.lastGap.from > run.lastGap.to || run.lastGap.from < run.created || run.lastGap.to > run.latest.at)
      || !Array.isArray(run.days) || !run.days.length || !Array.isArray(run.marks) || !run.marks.length || run.marks.length > 64
      || run.sequence !== run.wallet.positions.length + 2 * run.wallet.history.length) return false;
    const facts = summary(run.wallet, run.latest.prices);
    if (facts.equity === null || !equalMoney(facts.equity, run.latest.equity)) return false;
    let expectedBalance = run.rules.start;
    for (const p of [...run.wallet.positions, ...run.wallet.history]) {
      const asset = assets.find(a => a.symbol === p.symbol)!;
      const opened = Date.parse(p.opened);
      if (opened < run.created || opened > run.latest.at || (p.closed && (Date.parse(p.closed) < opened || Date.parse(p.closed) > run.latest.at))) return false;
      if (p.pricingSource !== 'moving-demo-v1' || (p.leverage ?? 1) !== 1 || p.automaticExits
        || !equalMoney(p.fee, orderCost({ ...asset, price: p.entry }, p.quantity).fee)) return false;
      if (p.closed) {
        const { net, exitFee } = exitBreakdown(p, p.exit!);
        if (!equalMoney(p.pnl!, net) || !equalMoney(p.exitFee!, exitFee)) return false;
        expectedBalance += net;
      } else expectedBalance -= p.fee;
    }
    if (Math.abs(expectedBalance - facts.balance) > 1e-7) return false;
    if (run.marks.some((m, i) => !validTime(m.at) || !Number.isFinite(m.equity) || m.at > run.latest.at || m.at < (i ? run.marks[i - 1].at : run.created))) return false;
    if (run.days.some((d, i) => !validTime(d.day) || !validTime(d.last.at) || d.last.at < run.created || !Number.isFinite(d.last.equity) || utcDay(d.last.at) !== d.day
      || d.start !== (i ? run.days[i-1].last.equity : run.rules.start) || !Number.isSafeInteger(d.skipped) || d.skipped < 0
      || (i < run.days.length - 1 && breachedFloors(challengeLevels(run.rules, d.start), d.last))
      || d.day !== (i ? run.days[i-1].day + dayMs * (1 + d.skipped) : utcDay(run.created)))) return false;
    const today = run.days[run.days.length - 1];
    if (today.last.at !== run.latest.at || today.last.equity !== run.latest.equity) return false;
    const result = challengeOutcome(run.rules, today.start, today.last, facts.balance, run.wallet.positions.length);
    if (result.status !== run.status || (result.status !== 'active' && run.suspended !== undefined)) return false;
    // A later recovery must never hide a breach in retained evidence, even
    // when the final mark alone would qualify for a pass.
    const days = new Map(run.days.map(d => [d.day, d]));
    for (const [index, mark] of run.marks.entries()) {
      const day = days.get(utcDay(mark.at));
      if (!day || mark.at > day.last.at) return false;
      if (index === run.marks.length - 1 && result.status !== 'active') {
        if (mark.at !== run.latest.at || mark.equity !== run.latest.equity) return false;
      } else if (breachedFloors(challengeLevels(run.rules, day.start), mark)) return false;
    }
    if (result.status !== 'failed') return run.breach === undefined;
    return run.breach?.at === result.breach.at && run.breach.equity === result.breach.equity
      && run.breach.daily === result.breach.daily && run.breach.overall === result.breach.overall;
  } catch { return false; }
}
