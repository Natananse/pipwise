import { readLearnerData, saveLearnerData } from './learnerStorage';
import { withStartupTimeout } from './startupTasks';

type Snapshot<T> = { value: T; ready: boolean; saving: boolean; error: string };
/** One synchronous writer per feature and learner. Only subscribe after mount.
 * Persistence runs in the same ordered, deletion-aware queue as the account.
 * A failed restore must never replace saved progress with the initial value.
 */
export function createRecord<T>(scope: string, key: string, initial: T, valid: (value: T) => boolean, active = () => true) {
  let state: Snapshot<T> = { value: initial, ready: false, saving: false, error: '' };
  let reading = false;
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot<T>) => {
    state = next;
    listeners.forEach(listener => listener());
  };
  const write = async (value: T) => {
    try {
      // Only bound the UI wait. The physical write stays serialized in learnerStorage.
      await withStartupTimeout(saveLearnerData(scope, key, JSON.stringify(value)), 'Saving activity timed out.');
      if (state.value === value && (state.error || state.saving)) publish({ ...state, saving: false, error: '' });
    } catch {
      if (state.value === value) publish({ ...state, saving: false, error: 'Changes are only in memory. Retry saving on this device.' });
    }
  };
  const retry = async () => {
    if (!active() || state.saving) return;
    if (state.ready) {
      publish({ ...state, saving: true });
      return write(state.value);
    }
    if (reading) return;
    reading = true;
    try {
      const raw = await withStartupTimeout(readLearnerData(scope, key), 'Loading activity timed out.');
      const value = raw === null ? initial : JSON.parse(raw);
      if (!valid(value)) throw new Error('Invalid record.');
      publish({ value, ready: true, saving: false, error: '' });
    } catch {
      publish({ ...state, error: 'Could not restore this activity. Your saved copy is unchanged.' });
    } finally {
      reading = false;
    }
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (!state.ready && !state.error) void retry();
      return () => { listeners.delete(listener); };
    },
    snapshot: () => state,
    retry,
    update(fn: (previous: T) => T, options?: { confirmSave: boolean }) {
      if (!active() || !state.ready) return;
      const value = fn(state.value);
      if (value === state.value) return;
      if (!valid(value)) {
        publish({ ...state, error: 'Unable to apply this change. Your previous result is safe.' });
        return;
      }
      // Report pending reward saves across sheet dismissals and reopens. Edits
      // like individual keystrokes don't need a second render on success.
      publish({ value, ready: true, saving: state.saving || !!options?.confirmSave, error: state.error });
      void write(value);
    },
  };
}
