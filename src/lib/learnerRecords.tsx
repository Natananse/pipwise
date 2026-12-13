import React, { createContext, useContext, useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { createRecord } from './learnerRecord';
import { useSession } from './session';
import { useWorkspace } from './workspace';

function registry(scope: string, enabled: boolean) {
  const records = new Map<string, unknown>();
  let mounted = false;
  const active = () => enabled && mounted;
  return {
    mount() {
      mounted = true;
      return () => { mounted = false; };
    },
    get<T,>(key: string, initial: T, valid: (value: T) => boolean) {
      if (!records.has(key)) records.set(key, createRecord(scope, key, initial, valid, active));
      return records.get(key) as ReturnType<typeof createRecord<T>>;
    },
  };
}

// Routes mount under the splash while identity is unresolved. A temporary
// demo scope must not claim an attempt or handle a previous learner's callbacks.
export function useLearnerActive() {
  const { loaded, initializationError } = useWorkspace();
  const auth = useSession();
  return loaded && !initializationError && auth.ready && !auth.initializationError
    && !auth.passwordRecovery && !!(auth.demo || auth.session);
}

const Records = createContext<ReturnType<typeof registry> | null>(null);
export function LearnerProvider({ children }: { children: React.ReactNode }) {
  const { storageScope } = useWorkspace();
  const enabled = useLearnerActive();
  const records = useMemo(() => registry(storageScope, enabled), [storageScope, enabled]);
  useLayoutEffect(() => records.mount(), [records]);
  return <Records.Provider value={records}>{children}</Records.Provider>;
}

export function useLearnerRecord<T>(key: string, initial: T, valid: (value: T) => boolean) {
  const records = useContext(Records);
  if (!records) throw new Error('Missing learner context');
  const store = records.get(key, initial, valid);
  const snapshot = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  return { ...snapshot, update: store.update, retry: store.retry };
}
