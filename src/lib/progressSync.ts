import { decodeSavedMarket } from './demoMarket';
import { canFinish, initialProgress, validProgress, type Attempt as LessonAttempt, type LessonProgress } from './lessonAttempts';
import { exercises } from './lessonExercises';
import { emptyPractice, validPractice, type Attempt as PuzzleAttempt, type PracticeLog } from './practiceLog';
import { initialWallet, type Position, type Wallet } from './simulator';
import { isSavedWallet } from './walletPersistence';

// Only this explicit subset may leave the learner's device. The authentication
// session, profile, replay imports and preferences are never part of a snapshot.
export type ProgressSnapshot = {
  version: 1;
  completed: string[];
  completedReplay: boolean;
  bookmarks: string[];
  favorites: string[];
  lessons: LessonProgress;
  practice: PracticeLog;
  wallet: Wallet;
  prices: string | null;
};
export type BackupStamp = { revision: string; updatedAt: string };
export type Backup = BackupStamp & { data: ProgressSnapshot };
export type SyncCursor = BackupStamp & { walletHash: string };
export const maxSnapshotBytes = 1_400_000;
export function validRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
}
export function validStamp(value: unknown): value is BackupStamp {
  const stamp = value as BackupStamp;
  return !!stamp && validRevision(stamp.revision) && typeof stamp.updatedAt === 'string' && Number.isFinite(Date.parse(stamp.updatedAt));
}

function only(value: unknown, keys: string[]) {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k));
}
function validLists(value: unknown) {
  return Array.isArray(value) && value.every(item => typeof item === 'string' && item.length <= 256);
}
export function validSnapshot(value: unknown): value is ProgressSnapshot {
  try {
    if (!only(value, ['version','completed','completedReplay','bookmarks','favorites','lessons','practice','wallet','prices'])) return false;
    const v = value as ProgressSnapshot;
    if (v.version !== 1 || typeof v.completedReplay !== 'boolean' || ![v.completed, v.bookmarks, v.favorites].every(validLists)
      || !only(v.lessons, ['version','course','practice','first','seasonRewards','days']) || !validProgress(v.lessons)
      || !only(v.practice, ['version','active','attempts']) || typeof v.practice.active !== 'string' || !validPractice(v.practice)
      || !only(v.wallet, ['cash','positions','history']) || !isSavedWallet(v.wallet)) return false;
    for (const a of [...Object.values(v.lessons.course), ...Object.values(v.lessons.practice)]) {
      if (!only(a, ['round','order','answers','checked','step'])) return false;
    }
    for (const a of Object.values(v.practice.attempts)) {
      if (!only(a, ['id','version','order','step','first','choice','math','tries','started','answered','explained','openedShare','day'])
        || typeof a.started !== 'string' || (a.answered !== undefined && (typeof a.answered !== 'string' || !a.first))
        || (a.day !== undefined && (typeof a.day !== 'string' || new Date(a.day).toISOString().slice(0, 10) !== a.day))
        || (a.choice !== undefined && typeof a.choice !== 'string')
        || (a.explained !== undefined && typeof a.explained !== 'boolean')
        || (a.openedShare !== undefined && typeof a.openedShare !== 'boolean')) return false;
    }
    const trades = [...v.wallet.positions, ...v.wallet.history];
    if (new Set(trades.map(p => p.id)).size !== trades.length || trades.some(p =>
      !only(p, ['id','symbol','direction','quantity','entry','fee','opened','stopLoss','takeProfit','closed','pnl','pricingSource','exit','exitFee','entryPlan','journal',
        'contractVersion','lots','leverage','entryMargin','automaticExits','exitReason'])
      || (p.entryPlan && !only(p.entryPlan, ['quantity','reason','plannedExit','lossLimit']))
      || (p.journal && !only(p.journal, ['reviewedAt','answer','note','emotion'])))) return false;
    const moving = v.wallet.positions.some(p => p.pricingSource === 'moving-demo-v1');
    return moving ? typeof v.prices === 'string' && !!decodeSavedMarket(v.prices, true) : v.prices === null;
  } catch { return false; }
}

export function snapshotOf(work: Pick<ProgressSnapshot, 'completed'|'favorites'|'bookmarks'|'wallet'> & { completedReplay?: boolean },
  lessons = initialProgress, practice = emptyPractice, prices: string | null = null): ProgressSnapshot {
  const data: ProgressSnapshot = {
    version: 1, completed: work.completed, bookmarks: work.bookmarks, favorites: work.favorites,
    completedReplay: !!work.completedReplay, wallet: work.wallet, lessons, practice,
    prices: work.wallet.positions.some(p => p.pricingSource === 'moving-demo-v1') ? prices : null,
  };
  if (!validSnapshot(data)) throw new Error('INVALID_PROGRESS');
  return data;
}

// A JSONB round trip may change object-key order. Array order is meaningful.
export function walletText(wallet: Wallet) {
  return JSON.stringify(wallet, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : value);
}
const union = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]));
const unused = (w: Wallet) => !w.positions.length && !w.history.length && w.cash === initialWallet.cash;

// A revision can also change when a different phone deletes and recreates
// the backup. A matching local cursor alone does not prove shared history.
function preservesTrades(previous: Wallet, next: Wallet) {
  const trades = new Map([...next.positions, ...next.history].map(trade => [trade.id, trade]));
  const retained = (trade: Position) => {
    const saved = trades.get(trade.id);
    return saved && saved.symbol === trade.symbol && saved.direction === trade.direction
      && saved.opened === trade.opened && saved.entry === trade.entry && saved.quantity === trade.quantity
      && saved.fee === trade.fee && saved.pricingSource === trade.pricingSource
      && saved.stopLoss === trade.stopLoss && saved.takeProfit === trade.takeProfit
      && saved.contractVersion === trade.contractVersion && saved.lots === trade.lots && saved.leverage === trade.leverage
      && saved.entryMargin === trade.entryMargin && saved.automaticExits === trade.automaticExits
      && (!trade.closed || (saved.closed === trade.closed && saved.exit === trade.exit
        && saved.exitFee === trade.exitFee && saved.pnl === trade.pnl && saved.exitReason === trade.exitReason));
  };
  // Closing a trade or editing/removing private notes is allowed.
  return previous.positions.every(retained) && previous.history.every(retained);
}

function lessonAttempt(id: string, a: LessonAttempt, b: LessonAttempt) {
  if (exercises[id].kind === 'reflect') {
    const [here] = a.answers, [there] = b.answers;
    // Reflections have no edit timestamps. Never discard one person's writing
    // just because a different copy has already been marked as reviewed.
    if (here.trim() && there.trim() && here !== there) throw new Error('REFLECTION_CONFLICT');
    if (!!here.trim() !== !!there.trim()) return here.trim() ? a : b;
  } else if (a.round !== b.round) {
    // A learner can start a new round even after passing. Course credit
    // and first scores are stored separately from the current attempt.
    return a.round > b.round ? a : b;
  }
  const passed = canFinish(id, a);
  if (passed !== canFinish(id, b)) return passed ? a : b;
  if (a.checked !== b.checked) return a.checked ? a : b;
  if (a.step !== b.step) return a.step > b.step ? a : b;
  const filled = (attempt: LessonAttempt) => attempt.answers.filter(answer => answer.trim()).length;
  return filled(a) >= filled(b) ? a : b;
}

function mergeAttempts(local: LessonProgress['course'], saved: LessonProgress['course']) {
  const merged = { ...saved };
  for (const [id, a] of Object.entries(local)) {
    merged[id] = saved[id] ? lessonAttempt(id, a, saved[id]) : a;
  }
  return merged;
}

function puzzleAttempt(a: PuzzleAttempt, b: PuzzleAttempt): PuzzleAttempt {
  if (a.id !== b.id) throw new Error('INVALID_PROGRESS');
  // The first answer determines the score. Later retries can advance the
  // question without replacing that answer or erasing earlier events.
  const first = b.answered && (!a.answered || Date.parse(b.answered) < Date.parse(a.answered)) ? b : a;
  let latest = first;
  if (a.tries !== b.tries) latest = a.tries > b.tries ? a : b;
  else if (a.step !== b.step) latest = a.step === 'explanation' ? a : b;
  return {
    ...latest, started: first.started, first: first.first, answered: first.answered,
    explained: a.explained || b.explained, openedShare: a.openedShare || b.openedShare,
  };
}

/** Combine independent learning activity, never add ad credits or concatenate
 * financial histories. Two changed wallets must stop before either write. */
export function reconcileProgress(local: ProgressSnapshot, cloud: Backup | null, cursor: SyncCursor | null, localHash: string, remoteHash?: string) {
  if (!validSnapshot(local) || (cloud && (!validStamp(cloud) || !validSnapshot(cloud.data)))) throw new Error('INVALID_PROGRESS');
  if (!cloud) return local;
  if (cursor?.revision === cloud.revision) {
    if (!preservesTrades(cloud.data.wallet, local.wallet)) throw new Error('WALLET_CONFLICT');
    return local;
  }
  return mergeProgress(local, cloud.data, cursor, localHash, remoteHash);
}

export function mergeProgress(local: ProgressSnapshot, other: ProgressSnapshot, cursor: SyncCursor | null = null, localHash?: string, remoteHash?: string) {
  if (!validSnapshot(local) || !validSnapshot(other)) throw new Error('INVALID_PROGRESS');
  const sameWallet = walletText(local.wallet) === walletText(other.wallet);
  let takeRemote = false;
  if (!sameWallet && !unused(other.wallet)) {
    if (unused(local.wallet)) takeRemote = true;
    else if (cursor && cursor.walletHash === localHash) {
      if (!preservesTrades(local.wallet, other.wallet)) throw new Error('WALLET_CONFLICT');
      takeRemote = true;
    } else if (!cursor || cursor.walletHash !== remoteHash || !preservesTrades(other.wallet, local.wallet)) {
      throw new Error('WALLET_CONFLICT');
    }
  }
  let prices = takeRemote ? other.prices : local.prices;
  // A phone can keep observing newer quotes without changing its wallet.
  if (local.prices && other.prices && local.prices !== other.prices) {
    const here = JSON.parse(local.prices), there = JSON.parse(other.prices);
    if ((here.originAt ?? here.asOf) !== (there.originAt ?? there.asOf)) throw new Error('WALLET_CONFLICT');
    prices = there.asOf > here.asOf ? other.prices : local.prices;
  }
  const a = local.lessons, b = other.lessons;
  const seasonRewards = { ...b.seasonRewards };
  for (const [key, credit] of Object.entries(a.seasonRewards ?? {})) {
    if (credit && credit > (seasonRewards[Number(key)] ?? 0)) seasonRewards[Number(key)] = credit;
  }
  const attempts = { ...other.practice.attempts };
  for (const [key, attempt] of Object.entries(local.practice.attempts)) {
    const remote = attempts[key];
    attempts[key] = remote ? puzzleAttempt(attempt, remote) : attempt;
  }
  const fresh = !local.completed.length && !Object.keys(a.course).length && !Object.keys(local.practice.attempts).length && unused(local.wallet);
  return snapshotOf({
    completed: union(local.completed, other.completed), completedReplay: local.completedReplay || other.completedReplay,
    bookmarks: union(local.bookmarks, other.bookmarks), favorites: union(local.favorites, other.favorites),
    wallet: takeRemote ? other.wallet : local.wallet,
  }, {
    version: 1, seasonRewards, first: { ...b.first, ...a.first }, days: union(a.days ?? [], b.days ?? []).sort(),
    course: mergeAttempts(a.course, b.course), practice: mergeAttempts(a.practice, b.practice),
  }, {
    version: 1, active: fresh ? other.practice.active : local.practice.active, attempts,
  }, prices);
}
