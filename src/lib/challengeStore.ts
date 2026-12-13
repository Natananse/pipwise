import { readLearnerData, saveLearnerData } from './learnerStorage';
import { createPersistenceQueue } from './persistence';
import { withStartupTimeout } from './startupTasks';
import { markChallenge, startChallenge, tradeChallenge, validChallenge, validChallengeId, type ChallengeAction, type ChallengeQuote, type ChallengeRules, type ChallengeRun } from './virtualChallenge';

type Book = { current: ChallengeRun | null; archives: string[] };
type Snapshot = Book & { ready: boolean; error: string; archiving: boolean };
const key = 'challenge.v1';
const restoreLimit = 120;
const archiveKey = (id: string) => 'challenge.archive.' + id;
function validateBook(book: Book) {
  if (!book || !Array.isArray(book.archives) || !book.archives.every(validChallengeId)
    || new Set(book.archives).size !== book.archives.length
    || (book.current !== null && (!validChallenge(book.current) || book.archives.includes(book.current.id)))) throw new Error('Invalid challenge.');
  if (book.current) Object.freeze(book.current.rules);
}

/** A single synchronous writer per mounted learner. The subscription above
 * the routes sees every price event even if React batches screen updates. */
export function createChallengeStore(scope: string, persistPrices: () => Promise<unknown>, active = () => true) {
  const listeners = new Set<() => void>();
  const queue = createPersistenceQueue(true);
  let state: Snapshot = { current: null, archives: [], ready: false, error: '', archiving: false };
  let reading = false;
  const restoring: ChallengeQuote[] = [];
  let unverifiedEvents = 0;
  let lastUnverified: ChallengeQuote | undefined;
  let pendingArchive: ChallengeRun | null = null;
  let needsPriceSave = false;
  function publish(next: Snapshot) {
    state = next;
    listeners.forEach(listener => listener());
  }
  async function restore() {
    if (!active() || state.ready || reading) return;
    reading = true;
    if (state.error) publish({ ...state, error: '' });
    try {
      const raw = await withStartupTimeout(readLearnerData(scope, key), 'Loading the challenge took too long.');
      if (!active()) return;
      const book: Book = raw === null ? { current: null, archives: [] } : JSON.parse(raw);
      validateBook(book);
      // Other market screens may already be active during a slow local read.
      // Evaluate their observed ticks in order before showing this ledger.
      let resumed = book.current && restoring.reduce(markChallenge, book.current);
      if (lastUnverified && resumed?.status === 'active' && !resumed.unverifiedEvents) {
        // A later quote cannot prove that no intermediate tick breached a
        // floor. A flat ledger has no such exposure and may safely advance.
        resumed = resumed.wallet.positions.length ? {
          ...resumed, unverifiedEvents,
          suspended: 'Some price changes could not be checked while loading open positions. The result cannot be verified. Archive and reset to try again.',
        } : markChallenge(resumed, lastUnverified);
      }
      restoring.length = 0;
      unverifiedEvents = 0;
      lastUnverified = undefined;
      publish({ ...book, current: resumed, ready: true, error: '', archiving: false });
      if (resumed !== book.current) await commit(resumed);
    } catch {
      publish({ ...state, error: 'Could not restore the challenge. Its saved ledger is unchanged.' });
    } finally { reading = false; }
  }
  function commit(current: ChallengeRun | null, savePrices = false, archive?: ChallengeRun) {
    if (archive) pendingArchive = archive;
    const book: Book = { current, archives: archive ? [archive.id, ...state.archives] : state.archives };
    const toArchive = pendingArchive;
    // Capture at the mutation boundary, before another market tick. Persist
    // first-breach evidence even if saving the rest of the market fails.
    const priceSave = savePrices ? persistPrices().then(() => true, () => false) : null;
    publish({ ...book, ready: true, error: state.error, archiving: !!toArchive });
    return queue(async () => {
      try {
        if (priceSave) needsPriceSave = !(await priceSave);
        if (toArchive) await saveLearnerData(scope, archiveKey(toArchive.id), JSON.stringify(toArchive));
        await saveLearnerData(scope, key, JSON.stringify(book));
        if (toArchive) pendingArchive = null;
        if (needsPriceSave) throw new Error('Price save failed.');
        if (state.current === current && (state.error || state.archiving)) publish({ ...state, archiving: false, error: '' });
      } catch {
        publish({ ...state, archiving: false, error: 'The latest challenge changes are only in memory. Retry saving before trading.' });
      }
    });
  }
  function mark(quote: ChallengeQuote) {
    if (!active()) return;
    if (!state.ready) {
      // Preserve the earliest observations, especially the first breach.
      if (restoring.length < restoreLimit) restoring.push(quote);
      else { unverifiedEvents++; lastUnverified = quote; }
      return;
    }
    const run = state.current;
    if (!run || run.status !== 'active') return;
    const next = markChallenge(run, quote);
    if (next === run) return;
    // The same-day flat quote only guards against stale order confirmations.
    // Save on a fill, a rollover or a change in verification state.
    if (!run.wallet.positions.length && !run.suspended && !next.suspended
        && !state.error && next.days.length === run.days.length) {
      publish({ ...state, current: next });
      return;
    }
    return commit(next);
  }
  function checkReady() {
    if (!active()) throw new Error('This practice account is no longer active.');
    if (!state.ready || state.error || state.archiving) throw new Error('Wait for the challenge to finish saving.');
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    restore, mark,
    retry() {
      if (active()) return state.ready ? commit(state.current, needsPriceSave) : restore();
    },
    start(rules: ChallengeRules, quote: ChallengeQuote) {
      checkReady();
      if (state.current) return;
      const next = startChallenge(rules, quote);
      if (state.archives.includes(next.id)) throw new Error('Could not create a unique challenge. Try again.');
      return commit(next, true);
    },
    trade(quote: ChallengeQuote, action: ChallengeAction) {
      checkReady();
      const run = state.current;
      if (!run || run.status !== 'active' || run.id !== action.account || run.sequence !== action.sequence) return;
      // Preserve pre-fill evaluation even if validateOrder rejects the ticket.
      const checked = markChallenge(run, quote);
      let next: ChallengeRun;
      try { next = tradeChallenge(checked, quote, action); }
      catch (e) { if (checked !== run) void commit(checked); throw e; }
      if (next !== run) return commit(next, next.sequence !== run.sequence);
    },
    archiveConfirmed(account: string) {
      checkReady();
      const run = state.current;
      if (!run || run.id !== account) return;
      // Publish the archive ID only after the report itself is durable. The
      // old book remains a complete recovery point after an interrupted write.
      return commit(null, false, run);
    },
    async report(id: string): Promise<ChallengeRun> {
      if (!active() || !state.archives.includes(id)) throw new Error('Unknown challenge report.');
      const raw = await withStartupTimeout(readLearnerData(scope, archiveKey(id)), 'Loading the report took too long.');
      if (!active()) throw new Error('This practice account is no longer active.');
      const report = raw === null ? null : JSON.parse(raw);
      if (!report || report.id !== id || !validChallenge(report)) throw new Error('Could not verify the saved challenge.');
      Object.freeze(report.rules);
      return report;
    },
  };
}
