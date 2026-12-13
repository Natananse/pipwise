const activeWrites = new Set<Promise<unknown>>();
const learnerWrites = new Set<Promise<unknown>>();
let resetInProgress = false;

export async function settleLearnerWrites() {
  await Promise.allSettled([...learnerWrites]);
}

/** Stop queued old saves before erasing a deleted account's local workspace. */
export async function pausePersistenceForAccountDeletion() {
  resetInProgress = true;
  await Promise.allSettled([...activeWrites]);
}

/** Called only after providers have remounted with an empty workspace. */
export function resumePersistenceAfterAccountDeletion() { resetInProgress = false; }

/** Serialize writes so a slower older save cannot replace newer preferences. */
export function createPersistenceQueue(learnerData = false) {
  let pending: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    // Check both ends of the wait. Resuming a new provider must not revive
    // an old account's callback submitted while deletion was still running.
    const blocked = resetInProgress;
    const result = pending.then(() => blocked || resetInProgress ? undefined as T : operation());
    activeWrites.add(result);
    if (learnerData) learnerWrites.add(result);
    const release = () => { activeWrites.delete(result); learnerWrites.delete(result); };
    void result.then(release, release);
    // Keep the queue usable after a failed write, while rejecting its caller.
    pending = result.catch(() => undefined);
    return result;
  };
}
