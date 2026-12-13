import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { createChallengeStore } from './challengeStore';
import { demoMarket } from './demoMarket';
import { persistDemoMarket, useChallengeMarketActivity, useDemoMarketStatus } from './demoMarketProvider';
import { useLearnerActive } from './learnerRecords';
import { challengeQuote } from './virtualChallenge';
import { useWorkspace } from './workspace';

type Store = ReturnType<typeof createChallengeStore>;
const Context = createContext<Store | null>(null);
function createScopedStore(scope: string) {
  let active = false;
  return {
    store: createChallengeStore(scope, () => persistDemoMarket(scope), () => active),
    activate() { active = true; return () => { active = false; }; },
  };
}

export function VirtualChallengeProvider({ children }: { children: React.ReactNode }) {
  const { storageScope } = useWorkspace();
  const { ready } = useDemoMarketStatus();
  const enabled = useLearnerActive() && ready;
  const { store, activate } = useMemo(() => createScopedStore(storageScope), [storageScope]);
  // The demo workspace also mounts during sign-in. Only a learner who has
  // entered practice can advance an exposed account or confirm a ticket.
  useLayoutEffect(() => enabled ? activate() : undefined, [enabled, activate]);
  // Subscribe only to lifecycle changes here. A new mark must not re-render
  // the router and unrelated screens or keep the clock running for a flat run.
  const phase = useSyncExternalStore(store.subscribe, () => {
    const { ready, current: run } = store.snapshot();
    if (!ready) return 'loading';
    if (run?.unverifiedEvents) return 'idle';
    return run?.status === 'active' ? run.wallet.positions.length ? 'exposed' : 'flat' : 'idle';
  }, () => 'idle');
  useChallengeMarketActivity(enabled && phase === 'exposed');
  useEffect(() => { if (enabled) void store.restore(); }, [enabled, store]);
  useEffect(() => {
    if (!enabled || phase === 'idle') return;
    const observe = () => { void store.mark(challengeQuote(demoMarket.getSnapshot())); };
    const stop = demoMarket.subscribe(observe);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') return;
      observe();
      timer = setTimeout(schedule, 86400000 - Date.now() % 86400000);
    };
    const listener = AppState.addEventListener('change', schedule);
    schedule();
    return () => { clearTimeout(timer); listener.remove(); stop(); };
  }, [enabled, phase, store]);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useVirtualChallenge() {
  const store = useContext(Context);
  if (!store) throw new Error('VirtualChallengeProvider is missing.');
  const snapshot = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  return { ...snapshot, store };
}
