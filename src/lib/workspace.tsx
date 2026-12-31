import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { initialWallet, Wallet, openOrder, closePosition, settlePractice, Direction, type EntryPlan, type OrderSettings, type Reflection } from './simulator';
import { Asset, assets } from './market';
import { createPersistenceQueue } from './persistence';
import { isLanguage, type Language } from './languages';
import { translate } from './translations';
import { StartupTimeoutError, withStartupTimeout } from './startupTasks';
import { decodeSavedMarket, demoMarket } from './demoMarket';
import { learnerScope, restoreLearnerStorage, scopedKey, type RestoredLearner } from './learnerStorage';
import { persistDemoMarket, useDemoMarketStatus } from './demoMarketProvider';
import { isSavedWallet } from './walletPersistence';
export type { Language } from './languages';
export const CURRENT_ONBOARDING_VERSION = 1;
export type Preferences = { experience: string; markets: string[]; goal: string };
export type OnboardingStep = 0 | 1 | 2 | 3;
export type OnboardingDraft = { language: Language; preferences: Preferences; step: OnboardingStep };
export type ProfilePreferences = { displayName: string; avatarId: 'trader' | 'bull' | 'owl'; accountId?: string };
type Data = { lastSymbol?: string; completedReplay?: boolean; practiceReminder?: boolean; dismissedGuide?: boolean; profile: ProfilePreferences; practiceSet?: number; predictionAnswers: Record<string, 'up' | 'down'>; language: Language; preferences: Preferences; onboardingDraft: OnboardingDraft | null; onboardingVersion: number; favorites: string[]; bookmarks: string[]; completed: string[]; notifications: boolean; wallet: Wallet };
const defaults: Data = { profile: { displayName: '', avatarId: 'trader' }, predictionAnswers: {}, language: 'en', preferences: { experience: '', markets: [], goal: '' }, onboardingDraft: null, onboardingVersion: 0, favorites: ['EUR/USD', 'BTC/USD', 'XAU/USD'], bookmarks: [], completed: [], notifications: true, wallet: initialWallet };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string');

/** Reject corrupt saved data without replacing the user's existing workspace. */
export function parseWorkspaceData(raw: string, requireWallet = false): Data {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) throw new Error('Invalid saved workspace.');
  if (parsed.language !== undefined && !isLanguage(parsed.language))
    throw new Error('Invalid saved language.');
  if (parsed.onboardingVersion !== undefined
    && (typeof parsed.onboardingVersion !== 'number' || !Number.isInteger(parsed.onboardingVersion) || parsed.onboardingVersion < 0))
    throw new Error('Invalid saved onboarding version.');
  const preferences = parsed.preferences;
  if (preferences !== undefined) {
    if (!isRecord(preferences)
      || (preferences.experience !== undefined && typeof preferences.experience !== 'string')
      || (preferences.goal !== undefined && typeof preferences.goal !== 'string')
      || (preferences.markets !== undefined && !isStringArray(preferences.markets)))
      throw new Error('Invalid saved preferences.');
  }
  const draft = parsed.onboardingDraft;
  if (draft !== undefined && draft !== null) {
    if (!isRecord(draft) || !isLanguage(draft.language)
      || !Number.isInteger(draft.step) || Number(draft.step) < 0 || Number(draft.step) > 3
      || !isRecord(draft.preferences) || typeof draft.preferences.experience !== 'string'
      || typeof draft.preferences.goal !== 'string' || !isStringArray(draft.preferences.markets))
      throw new Error('Invalid saved onboarding progress.');
  }
  for (const key of ['favorites', 'bookmarks', 'completed']) {
    if (parsed[key] !== undefined && !isStringArray(parsed[key]))
      throw new Error('Invalid saved list.');
  }
  if (parsed.notifications !== undefined && typeof parsed.notifications !== 'boolean')
    throw new Error('Invalid notification preference.');
  const profile = parsed.profile;
  if (profile !== undefined && (!isRecord(profile) || typeof profile.displayName !== 'string'
    || !['trader', 'bull', 'owl'].includes(String(profile.avatarId))
    || (profile.accountId !== undefined && (typeof profile.accountId !== 'string' || !profile.accountId.trim()
      || profile.accountId.length > 256 || /[\u0000-\u001f\u007f-\u009f]/u.test(profile.accountId))))) throw new Error('Invalid saved profile.');
  if (parsed.lastSymbol !== undefined && !assets.some(a => a.symbol === parsed.lastSymbol))
    throw new Error('Invalid saved market.');
  if (parsed.dismissedGuide !== undefined && typeof parsed.dismissedGuide !== 'boolean')
    throw new Error('Invalid guide setting.');
  if (parsed.completedReplay !== undefined && typeof parsed.completedReplay !== 'boolean')
    throw new Error('Invalid replay milestone.');
  if (parsed.practiceReminder !== undefined && typeof parsed.practiceReminder !== 'boolean')
    throw new Error('Invalid reminder preference.');
  const predictionAnswers = parsed.predictionAnswers;
  if (parsed.practiceSet !== undefined && (typeof parsed.practiceSet !== 'number'
    || !Number.isInteger(parsed.practiceSet) || parsed.practiceSet < 0 || parsed.practiceSet > 55))
    throw new Error('Invalid saved practice set.');
  if (predictionAnswers !== undefined && (!isRecord(predictionAnswers)
    || Object.values(predictionAnswers).some(value => value !== 'up' && value !== 'down'))) throw new Error('Invalid saved practice answers.');
  const wallet = parsed.wallet;
  if ((requireWallet || wallet !== undefined) && !isSavedWallet(wallet))
    throw new Error('Invalid saved wallet.');
  return {
    ...defaults, ...parsed as Partial<Data>,
    preferences: { ...defaults.preferences, ...preferences as Partial<Preferences> | undefined },
  };
}

function serializeWorkspace(data: Data, scope?: string) {
  return JSON.stringify(scope ? { ...data, ownerScope: scope } : data);
}

export function restoreWorkspace(scope: string, restoredAccountId?: string | null) {
  return restoreLearnerStorage(scope, restoredAccountId, {
    migrate(legacy, setup) {
      // Every persisted v1 workspace included a wallet. Only a genuinely new
      // scope may use defaults when importing a subset of setup preferences.
      const original = legacy === null ? null : parseWorkspaceData(legacy, true);
      // Older wallets can predate setup. The user may just have answered all
      // three questions before verifying an email. Keep existing setup and
      // unfinished drafts authoritative whenever present.
      if (original && (original.onboardingVersion >= CURRENT_ONBOARDING_VERSION || original.onboardingDraft || setup === legacy))
        return serializeWorkspace(original, scope);
      const source = setup === null ? {} : JSON.parse(setup);
      const answers = source?.preferences;
      const onboarding = parseWorkspaceData(JSON.stringify({
        language: source?.language,
        onboardingVersion: source?.onboardingVersion,
        preferences: answers && { experience: answers.experience, markets: answers.markets, goal: answers.goal },
      }));
      if (!original) return serializeWorkspace(onboarding, scope);
      if (onboarding.onboardingVersion < CURRENT_ONBOARDING_VERSION) return serializeWorkspace(original, scope);
      return serializeWorkspace({
        ...original,
        language: JSON.parse(legacy!).language ?? onboarding.language,
        onboardingVersion: onboarding.onboardingVersion,
        preferences: {
          experience: original.preferences.experience || onboarding.preferences.experience,
          markets: original.preferences.markets.length ? original.preferences.markets : onboarding.preferences.markets,
          goal: original.preferences.goal || onboarding.preferences.goal,
        },
      }, scope);
    },
    validate({ workspace, prices }) {
      const raw = JSON.parse(workspace);
      if (raw?.ownerScope !== scope || raw.wallet === undefined) throw new Error('Wrong or missing learner wallet.');
      const data = parseWorkspaceData(workspace);
      if (data.profile.accountId && learnerScope(data.profile.accountId) !== scope) throw new Error('Wrong learner profile.');
      if (prices === null) {
        if (data.wallet.positions.some(position => position.pricingSource === 'moving-demo-v1'))
          throw new Error('Saved prices are missing for open positions.');
      } else if (!decodeSavedMarket(prices)) throw new Error('Invalid saved prices.');
    },
  });
}

const Context = createContext<ReturnType<typeof useWorkspaceState>>(null!);
const pendingExitMessage = 'Automatic exit pending. Prices paused while saving. Retry when storage is available.';
const pendingExitMessageAm = 'ራስ-ሰር መዝጊያው በመጠባበቅ ላይ ነው። መረጃው እስኪቀመጥ ዋጋዎች ቆመዋል። የማከማቻ ቦታ ሲኖር እንደገና ይሞክሩ።';
function currentMarks() {
  const snapshot = demoMarket.getSnapshot();
  const marks: Record<string, number> = {};
  for (const { symbol, asOf, price } of Object.values(snapshot.quotes)) {
    if (asOf === snapshot.asOf) marks[symbol] = price;
  }
  return marks;
}

function useWorkspaceState(storageScope?: string, restored?: RestoredLearner | null) {
  const { ready: demoReady } = useDemoMarketStatus();
  const workspaceKey = storageScope ? scopedKey(storageScope, 'workspace.v2') : 'pipswise.workspace.v1';
  const save = useCallback((value: Data) => AsyncStorage.setItem(workspaceKey, serializeWorkspace(value, storageScope)), [workspaceKey, storageScope]);
  const [data, setData] = useState<Data>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [initializationError, setInitializationError] = useState('');
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const [exitState, setExitState] = useState<'saving' | 'retry' | null>(null);
  const retryInitialization = () => {
    setLoaded(false);
    setInitializationError('');
    setInitializationAttempt(value => value + 1);
  };
  const latest = useRef(data);
  const enqueue = useRef(createPersistenceQueue(true));
  const mounted = useRef(true);
  const savingTrade = useRef(false);
  const retryExit = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (restored === null) return;
    mounted.current = true;
    let active = true;
    withStartupTimeout(
      restored ? Promise.resolve(restored.workspace) : AsyncStorage.getItem(workspaceKey),
      'Loading your saved workspace took too long. Please try again. Your saved data has not been changed.',
    ).then(value => {
      if (!active) return;
      const saved = value === null ? defaults : parseWorkspaceData(value);
      latest.current = saved;
      setData(saved);
    }).catch(error => {
      if (active) setInitializationError(error instanceof StartupTimeoutError ? error.message : 'Could not load your saved workspace. Please try again. Your saved data has not been changed.');
    }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; mounted.current = false; };
  }, [initializationAttempt, restored, workspaceKey]);
  const writable = useCallback(() => mounted.current && (!storageScope || (loaded && !initializationError && !!restored)),
    [storageScope, loaded, initializationError, restored]);
  const update = (patch: Partial<Data>) => {
    if (!writable()) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setData(next);
    void enqueue.current(async () => {
      // Keep the wallet paired with the marks saved for it. A later order may
      // update memory while its predecessor is waiting for native storage.
      const saved = latest.current;
      if (demoReady && (patch.wallet || saved.wallet.positions.some(position => position.pricingSource === 'moving-demo-v1'))) await persistDemoMarket(storageScope);
      await save(saved);
    })
      .then(() => setStorageError(''))
      .catch(() => setStorageError('Could not save locally. Keep the app open to retain this session.'));
  };
  // Orders must be durable before the UI confirms a fill. Keep the last
  // committed wallet visible if either write fails, so a retry is safe.
  const commitWallet = useCallback(async (wallet: Wallet, automatic = false) => {
    if (!writable() || !loaded || initializationError || !demoReady) throw new Error('Restoring your practice account. Please try again in a moment.');
    if (!automatic && retryExit.current) throw new Error(pendingExitMessage);
    if (savingTrade.current) throw new Error('A trade is still saving. Please wait.');
    savingTrade.current = true;
    const release = demoMarket.hold();
    try {
      const committed = await enqueue.current(async () => {
        await persistDemoMarket(storageScope);
        await save({ ...latest.current, wallet });
        // Preferences may have changed while storage was writing.
        latest.current = { ...latest.current, wallet };
        setData(latest.current);
        return true;
      });
      if (!committed) throw new Error('Workspace reset in progress.');
      setStorageError('');
    } catch {
      const message = 'Could not save this trade. Your positions are unchanged. Check device storage and try again.';
      if (!automatic) setStorageError(message);
      throw new Error(message);
    } finally {
      savingTrade.current = false;
      release();
    }
  }, [writable, loaded, initializationError, demoReady, storageScope, save]);

  // Observe the shared feed synchronously, independently of React rendering.
  // Persist the triggering quote first and never advance it during a retry.
  // On restart the old wallet will see the same trigger, or the committed
  // wallet will no longer contain those positions. Both paths settle once.
  useEffect(() => {
    if (!loaded || !demoReady || initializationError) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let release: (() => void) | undefined;
    const evaluate = () => {
      if (!active || savingTrade.current || retryExit.current) return;
      const before = latest.current.wallet;
      if (!before.positions.some(p => p.automaticExits || (p.leverage ?? 1) > 1)) return;
      const next = settlePractice(before, currentMarks());
      if (next === before) return;
      release = demoMarket.hold();
      setExitState('saving');
      let writing: Promise<void> | undefined;
      const retry = (): Promise<void> => {
        if (writing) return writing;
        clearTimeout(timer);
        writing = commitWallet(next, true).then(() => {
          if (!active) return;
          release?.();
          release = undefined;
          retryExit.current = null;
          setExitState(null);
        }).catch(() => {
          if (!active) return;
          setExitState('retry');
          timer = setTimeout(retry, 5000);
        }).finally(() => { writing = undefined; });
        return writing;
      };
      retryExit.current = retry;
      void retry();
    };
    const unsubscribe = demoMarket.subscribe(evaluate);
    evaluate();
    return () => {
      active = false;
      unsubscribe();
      clearTimeout(timer);
      release?.();
      retryExit.current = null;
    };
  }, [commitWallet, demoReady, initializationError, loaded]);
  const persistPatch = async (patch: Partial<Data>) => {
    if (!writable()) throw new Error('Restoring your practice account. Please try again in a moment.');
    let expired = false;
    // Keep the physical write in the queue even if the UI's wait expires.
    // Releasing it early would let a late old write overwrite a newer retry.
    const write = enqueue.current(async () => {
      if (expired) return;
      const next = { ...latest.current, ...patch };
      if (demoReady && next.wallet.positions.some(position => position.pricingSource === 'moving-demo-v1')) await persistDemoMarket(storageScope);
      if (expired) return;
      await save(next);
      if (expired) return;
      const committed = { ...latest.current, ...patch };
      latest.current = committed;
      setData(committed);
    });
    try {
      await withStartupTimeout(write, 'Saving took too long. Please try again.');
      setStorageError('');
    } catch (error) {
      expired = true;
      setStorageError('Could not save your preferences. Please try again.');
      throw error;
    }
  };
  // Retry the latest in-memory copy through the same queue, without reloading
  // older progress from storage or replaying a failed order.
  const retrySave = () => retryExit.current?.() ?? persistPatch({});
  const persistOnboarding = (preferences: Preferences, language: Language) => persistPatch({
    preferences: { ...preferences, markets: [...preferences.markets] },
    language, onboardingDraft: null, onboardingVersion: CURRENT_ONBOARDING_VERSION,
  });
  const persistOnboardingDraft = (preferences: Preferences, language: Language, step: OnboardingStep) => persistPatch({
      language,
      onboardingDraft: { language, step, preferences: { ...preferences, markets: [...preferences.markets] } },
  });
  const toggle = (key: 'favorites' | 'bookmarks' | 'completed', value: string) => {
    const list = latest.current[key];
    update({ [key]: list.includes(value) ? list.filter(x => x !== value) : [...list, value] });
  };
  const exitError = exitState === 'retry' ? (data.language === 'am' ? pendingExitMessageAm : pendingExitMessage) : '';
  return { ...data, storageScope: storageScope ?? 'demo', loaded, initializationError, retryInitialization,
    automaticExitPending: exitState !== null, storageError: exitError || storageError, retrySave, update, persistOnboarding, persistOnboardingDraft, toggle,
    answerPrediction: (id: string, answer: 'up' | 'down') => {
      if (!latest.current.predictionAnswers[id]) update({ predictionAnswers: { ...latest.current.predictionAnswers, [id]: answer } });
    },
    t: (s: string) => translate(data.language, s),
    trade: async (a: Asset, d: Direction, q: number, sl: number | undefined, tp: number | undefined,
      entryPlan: Omit<EntryPlan, 'quantity'> | undefined, settings: OrderSettings) => {
      if (!demoReady) throw new Error('Restoring demo prices. Please try again in a moment.');
      const asset = demoMarket.getAsset(a.symbol);
      const quotes = currentMarks();
      if (quotes[asset.symbol] !== asset.price) throw new Error('Current prices are required for all open positions.');
      const wallet = openOrder(latest.current.wallet, asset, d, q, sl, tp, {
        pricingSource: 'moving-demo-v1', entryPlan, quotes, lots: settings.lots, leverage: settings.leverage, automaticExits: settings.automaticExits,
      });
      await commitWallet(wallet);
      return wallet.positions[0];
    },
    close: async (id: string) => {
      const position = latest.current.wallet.positions.find(p => p.id === id);
      if (position?.pricingSource === 'moving-demo-v1' && !demoReady) throw new Error('Restoring demo prices. Please try again in a moment.');
      const wallet = closePosition(latest.current.wallet, id, position?.pricingSource === 'moving-demo-v1' ? demoMarket.getQuote(position.symbol).price : undefined);
      await commitWallet(wallet);
      return wallet.history[0];
    },
    saveJournal: async (id: string, reflection: Omit<Reflection, 'reviewedAt'> | null) => {
      const wallet = latest.current.wallet;
      const index = wallet.history.findIndex(position => position.id === id);
      if (index < 0) throw new Error('Choose a closed practice trade.');
      const history = [...wallet.history];
      const position = { ...history[index] };
      if (reflection) {
        position.journal = { ...reflection, reviewedAt: new Date().toISOString() };
      } else {
        // Delete private text and the original plan, preserving the immutable
        // financial record and every amount already included in the balance.
        delete position.entryPlan;
        delete position.journal;
      }
      history[index] = position;
      const next = { ...wallet, history };
      if (!isSavedWallet(next)) throw new Error('Check your journal entry before saving.');
      await commitWallet(next);
    },
  };
}
export function WorkspaceProvider({ children, storageScope, restored }: { children: React.ReactNode; storageScope?: string; restored?: RestoredLearner | null }) {
  const value = useWorkspaceState(storageScope, restored);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useWorkspace = () => useContext(Context);
