import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useIsFocused } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { createDemoMarket, demoMarket } from './demoMarket';
import { scopedKey } from './learnerStorage';
import { createPersistenceQueue } from './persistence';
import { withStartupTimeout } from './startupTasks';

const storageKey = 'pipwise-moving-demo-v1';
const missingPricesMessage = 'Saved demo prices are missing for your open positions. Try again. Your saved wallet has not been changed.';
const enqueueSave = createPersistenceQueue(true);
let currentScope: string | undefined;
let pendingSave: { key: string; revision: number; write: Promise<void> } | undefined;
const priceKey = (scope?: string) => scope === undefined ? storageKey : scopedKey(scope, 'prices.v1');
const inForeground = () => AppState.currentState === 'active';
function subscribeToVisibility(notify: () => void) {
  const subscription = AppState.addEventListener('change', notify);
  return () => subscription.remove();
}
const skipUpdates = () => () => {};

export function persistDemoMarket(scope?: string) {
  if (scope !== currentScope) return Promise.reject(new Error('Your practice account has changed.'));
  const key = priceKey(scope);
  // Capture the executable marks at the caller's save boundary, before waiting
  // behind another native write. Wallet saves can then use the same boundary.
  const revision = demoMarket.getSnapshot().revision;
  // Effect cleanup and the new inactive state can request the same save in one turn.
  if (pendingSave?.key === key && pendingSave.revision === revision) return pendingSave.write;
  const saved = demoMarket.stringify();
  const write = enqueueSave(() => AsyncStorage.setItem(key, saved)).finally(() => {
    if (pendingSave?.write === write) pendingSave = undefined;
  });
  pendingSave = { key, revision, write };
  return write;
}
type DemoContextValue = { paused: boolean; setPaused: (paused: boolean) => void; ready: boolean; storageError: string; retrySave: () => Promise<void>; initializationError: string; retryInitialization: () => void; activate: () => () => void };
const DemoContext = createContext<DemoContextValue | null>(null);

type DemoMarketProps = {
  children: React.ReactNode;
  storageScope?: string;
  restored?: { workspace: string | null; prices: string | null } | null;
};

export function DemoMarketProvider({ children, storageScope, restored }: DemoMarketProps) {
  const [paused, setPaused] = useState(false);
  const [activeViews, setActiveViews] = useState(0);
  // Re-check the current state after subscribing. Startup can finish between
  // the first render and the native visibility listener being attached.
  const foreground = useSyncExternalStore(subscribeToVisibility, inForeground, () => false);
  const hasConsumers = activeViews > 0;
  const [loadedScope, setLoadedScope] = useState<string | null | undefined>(null);
  const waiting = restored === null;
  const restoredPrices = restored?.prices;
  const restoredWorkspace = restored?.workspace;
  const ready = !waiting && loadedScope === storageScope;
  const [storageError, setStorageError] = useState('');
  const [initializationError, setInitializationError] = useState('');
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const retryInitialization = useCallback(() => {
    setLoadedScope(null);
    setInitializationError('');
    setInitializationAttempt(attempt => attempt + 1);
  }, []);
  const activate = useCallback(() => {
    setActiveViews(count => count + 1);
    return () => setActiveViews(count => Math.max(0, count - 1));
  }, []);
  useEffect(() => {
    if (waiting) return;
    let mounted = true;
    const restore = async () => {
      const initial = initializationAttempt === 0 && restoredPrices !== undefined;
      const value = initial ? restoredPrices : await AsyncStorage.getItem(priceKey(storageScope));
      if (value === null) {
        // Do not replace a missing price cache with fresh baselines while an
        // existing wallet still depends on its marks, even on an auth screen.
        const rawWorkspace = initial ? restoredWorkspace ?? null : await AsyncStorage.getItem(
          storageScope === undefined ? 'pipswise.workspace.v1' : scopedKey(storageScope, 'workspace.v2'),
        );
        const workspace = rawWorkspace === null ? null : JSON.parse(rawWorkspace);
        if (Array.isArray(workspace?.wallet?.positions)
          && workspace.wallet.positions.some((position: { pricingSource?: unknown } | null) => position?.pricingSource === 'moving-demo-v1')) {
          throw new Error(missingPricesMessage);
        }
      }
      return value;
    };
    withStartupTimeout(restore(), 'Loading saved demo prices took too long. Try again. Saved prices have not been changed.').then(value => {
      if (!mounted) return;
      // A new learner must never inherit the previous learner's clock or quotes.
      const prices = value ?? createDemoMarket().stringify();
      if (!demoMarket.restoreText(prices)) throw new Error('Invalid saved demo prices.');
      currentScope = storageScope;
      setLoadedScope(storageScope);
    }).catch(error => { if (mounted) setInitializationError(error instanceof Error && error.message === missingPricesMessage
      ? missingPricesMessage : 'Could not restore saved demo prices. Try again. Saved prices have not been changed.'); });
    return () => { mounted = false; };
  }, [initializationAttempt, restoredPrices, restoredWorkspace, storageScope, waiting]);
  const retrySave = useCallback(async () => {
    if (!ready) return;
    try {
      await persistDemoMarket(storageScope);
      setStorageError('');
    } catch {
      setStorageError('Demo prices could not be saved on this device.');
    }
  }, [ready, storageScope]);
  useEffect(() => {
    if (!ready) return;
    const save = () => { void retrySave(); };
    if (paused || !foreground || !hasConsumers) { save(); return; }
    // Keep one continuous interval when a second screen or a challenge
    // subscribes. Replacing it on each handoff can keep postponing a tick.
    let running = true;
    const timer = setInterval(() => {
      if (running && inForeground() && currentScope === storageScope) demoMarket.tick();
    }, 1000);
    const persistence = setInterval(save, 15000);
    return () => { running = false; clearInterval(timer); clearInterval(persistence); save(); };
  }, [paused, foreground, hasConsumers, ready, storageScope, retrySave]);
  const value = useMemo(() => ({ paused, setPaused, ready, storageError, retrySave, initializationError, retryInitialization, activate }), [paused, ready, storageError, retrySave, initializationError, retryInitialization, activate]);
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

/** Safe above the router's screen tree: no navigation hook or quote subscription. */
export function useDemoMarketStatus() {
  const context = useContext(DemoContext);
  if (!context) throw new Error('DemoMarketProvider is missing.');
  return { ready: context.ready, paused: context.paused, storageError: context.storageError, retrySave: context.retrySave, initializationError: context.initializationError, retryInitialization: context.retryInitialization };
}

/** A root-level challenge with open positions remains a price consumer while
 * the app is foregrounded. It must not depend on a specific route's focus. */
export function useChallengeMarketActivity(enabled: boolean) {
  const context = useContext(DemoContext);
  const activate = context?.activate;
  useEffect(() => enabled && activate ? activate() : undefined, [activate, enabled]);
}

export function useDemoMarket({ active = false, observe = true }: { active?: boolean; observe?: boolean } = {}) {
  const context = useContext(DemoContext);
  if (!context) throw new Error('DemoMarketProvider is missing.');
  const { activate } = context;
  const focused = useIsFocused();
  useFocusEffect(useCallback(() => active ? activate() : undefined, [active, activate]));
  // An exposed challenge can keep the feed running while Trade is hidden.
  // Read the current snapshot on focus without rebuilding hidden charts.
  const snapshot = useSyncExternalStore(focused && observe ? demoMarket.subscribe : skipUpdates, demoMarket.getSnapshot, demoMarket.getSnapshot);
  const quotes = useMemo<Record<string, number>>(() => context.ready ? Object.fromEntries(Object.entries(snapshot.quotes).map(([symbol, quote]) => [symbol, quote.price])) : {}, [context.ready, snapshot]);
  return { market: demoMarket, snapshot, quotes, paused: context.paused, setPaused: context.setPaused, ready: context.ready, storageError: context.storageError };
}
