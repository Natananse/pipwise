import { readLearnerData, saveLearnerData } from './learnerStorage';
import { createPersistenceQueue } from './persistence';
import { checkReplay, decideReplay, emptyLog, newReplayId, replayFrame, simulatedReplay, type ReplayData, type ReplayDecision, type ReplayLog } from './replay';

const dataKey = 'replay.data.v1';
const logKey = 'replay.steps.v1';

// Serialize each complete transition, including the pre-write check. A stale
// screen must never replace a later decision, even after restoring the same file.
const enqueue = createPersistenceQueue(true);
const revisions = new Map<string, number>();
async function transition(scope: string, current: ReplaySession | undefined, write: boolean,
  load: () => Promise<{ data: ReplayData; log: ReplayLog }>) {
  const result = await enqueue(async () => {
    const revision = revisions.get(scope) ?? 0;
    if (current && (current.scope !== scope || current.revision !== revision))
      throw new Error('This replay has changed. Reopen Replay to see the latest decisions.');
    const { data, log } = await load();
    if (write) revisions.set(scope, revision + 1);
    return { scope, revision: revisions.get(scope) ?? 0, data, log, frame: replayFrame(data, log) };
  });
  if (!result) throw new Error('Account cleanup in progress.');
  return result;
}
export type ReplaySession = {
  scope: string; revision: number; data: ReplayData; log: ReplayLog; frame: ReturnType<typeof replayFrame>;
};

/** Source replacement is one write. The fresh ID invalidates the previous
 * decisions even if the app closes before the first step on the new file. */
export async function restoreReplay(scope: string) {
  return transition(scope, undefined, false, async () => {
    const [file, steps] = await Promise.all([readLearnerData(scope, dataKey), readLearnerData(scope, logKey)]);
    const saved = file === null ? null : JSON.parse(file);
    const data = file === null ? simulatedReplay()
      : typeof saved === 'string' && /^simulated-v1-\d+-[0-9a-z]+$/.test(saved) ? { ...simulatedReplay(), id: saved } : checkReplay(saved);
    const log: ReplayLog = steps === null ? emptyLog(data) : JSON.parse(steps);
    if (typeof log?.id !== 'string' || (file === null && log.id !== data.id)) throw new Error('Invalid replay log or missing source.');
    return { data, log: log.id === data.id ? log : emptyLog(data) };
  });
}

export async function replaceReplay(scope: string, imported?: ReplayData, current?: ReplaySession) {
  return transition(scope, current, true, async () => {
    const source = imported ? checkReplay(imported) : simulatedReplay();
    const data = { ...source, id: newReplayId(source.simulated) };
    await saveLearnerData(scope, dataKey, JSON.stringify(data.simulated ? data.id : data));
    return { data, log: emptyLog(data) };
  });
}

export async function saveReplayStep(scope: string, current: ReplaySession, decision: ReplayDecision | 'restart') {
  return transition(scope, current, true, async () => {
    const log = decision === 'restart' ? emptyLog(current.data) : decideReplay(current.log, current.frame, decision);
    await saveLearnerData(scope, logKey, JSON.stringify(log));
    return { data: current.data, log };
  });
}
