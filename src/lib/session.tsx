import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { authConfigured, getAuthSession, publishAccountDeletion, signOut as accountSignOut, subscribeAuth, type AuthSession } from './neonAuth';
import { StartupTimeoutError, withStartupTimeout } from './startupTasks';
import { SecureStorageUnavailableError } from './secureStorage';
import { syncPendingRegistrationDetails } from './accountDetails';

type RecoveryInput = { email: string } | { token: string };

type Ctx = {
  ready: boolean; initializationError: string; retryInitialization: () => void; session: AuthSession | null; authConfigured: boolean; onboardingPreviewActive: boolean;
  canContinueOffline: boolean; continueOffline: () => void; restoredAccountId?: string | null;
  disclaimerAccepted: boolean; onboarded: boolean; demo: boolean; startDemo: () => Promise<void>; leaveDemo: () => Promise<void>; signOut: () => Promise<void>; resetOnboarding: () => Promise<void>;
  acceptDisclaimer: () => Promise<void>; finishOnboarding: () => Promise<void>;
  passwordRecovery: boolean; beginPasswordRecovery: (input?: RecoveryInput) => void;
  takePasswordRecovery: () => RecoveryInput | null; clearPasswordRecovery: () => void;
  accountDetailsError: string; retryAccountDetails: () => Promise<void>;
  finishAccountDeletion: (expectedAccountId?: string) => Promise<void>; accountDataVersion: number;
};
const SessionCtx = createContext<Ctx>(null as unknown as Ctx);
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [demo, setDemo] = useState(false);
  const [accountDataVersion, setAccountDataVersion] = useState(0);
  const [ready, setReady] = useState(false);
  const [localError, setLocalError] = useState('');
  const [authError, setAuthError] = useState('');
  const initializationError = localError || authError;
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const retryInitialization = () => {
    setReady(false);
    setLocalError('');
    setAuthError('');
    setInitializationAttempt(value => value + 1);
  };
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restoredAccountId, setRestoredAccountId] = useState<string | null | undefined>(undefined);
  const sessionRevision = useRef(0);
  const pauseRefresh = useRef(true);
  const [accountDetailsError, setAccountDetailsError] = useState('');
  const currentAccount = useRef<string | undefined>(undefined);
  const canContinueOffline = ready && !localError && !!authError && !session;
  const continueOffline = () => {
    if (!canContinueOffline || currentAccount.current) return;
    // This one-launch fallback must not replace the saved sign-in or grant
    // account privileges. The next launch will retry normal restoration.
    sessionRevision.current++;
    setDemo(true);
    setAuthError('');
  };
  const deletionCleanup = useRef<{ accountId?: string; promise: Promise<void>; pending: boolean } | null>(null);
  const retryAccountDetails = useCallback(async () => {
    if (!session) return;
    const accountId = session.user.id;
    try {
      await syncPendingRegistrationDetails(session);
      if (currentAccount.current === accountId) setAccountDetailsError('');
    } catch {
      if (currentAccount.current === accountId) setAccountDetailsError('Your account is ready, but your country and phone details have not synced yet. Retry from your profile.');
    }
  }, [session]);
  // Keep setup visible on full development reloads, regardless of the Metro
  // command. Completion releases the current run; production honors saved setup.
  const [onboardingPreviewActive, setOnboardingPreviewActive] = useState(
    typeof __DEV__ !== 'undefined' && __DEV__ && process.env.EXPO_PUBLIC_PREVIEW_ONBOARDING !== '0',
  );
  const [disclaimerAccepted, setD] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  // The next reset screen consumes this once. Never persist an address or
  // recovery secret in router params, browser history or device storage.
  const recoveryInput = useRef<RecoveryInput | null>(null);
  const beginPasswordRecovery = useCallback((input?: RecoveryInput) => {
    recoveryInput.current = input ?? null;
    // An ordinary signed-out email code does not lock navigation to this form.
    setPasswordRecovery(!input || 'token' in input);
  }, []);
  const takePasswordRecovery = useCallback(() => {
    const pending = recoveryInput.current;
    recoveryInput.current = null;
    return pending;
  }, []);
  const clearPasswordRecovery = useCallback(() => {
    recoveryInput.current = null;
    setPasswordRecovery(false);
  }, []);
  const [onboarded, setO] = useState(false);

  useEffect(() => {
    let active = true;
    let authChanged = false;
    pauseRefresh.current = true;
    const unsubscribe = subscribeAuth(nextSession => {
      authChanged = true;
      if (!active) return;
      sessionRevision.current++;
      pauseRefresh.current = false;
      if (!nextSession || currentAccount.current !== nextSession.user.id) clearPasswordRecovery();
      currentAccount.current = nextSession?.user.id;
      setSession(nextSession);
      setAuthError('');
      setDemo(false);
    });
    void (async () => {
      const [localResult, authResult] = await Promise.allSettled([
        withStartupTimeout(
          AsyncStorage.multiGet(['demo', 'disclaimer', 'onboarded']),
          'Loading your saved setup took too long. Please try again.',
        ),
        authConfigured ? withStartupTimeout(
          getAuthSession({ restoring: true, timeout: 10000 }),
          'Restoring your sign-in session took too long. Check your connection and try again.',
        ) : Promise.resolve(null),
      ]);
      if (!active) return;
      let offlineDemo = false;
      if (localResult.status === 'fulfilled') {
        const saved = Object.fromEntries(localResult.value);
        if (!authChanged) {
          const restoreDemo = saved.demo === '1' && !(authResult.status === 'fulfilled' && authResult.value);
          setRestoredAccountId(saved.demo === '1' ? undefined : authResult.status === 'fulfilled' ? authResult.value?.user.id : null);
          offlineDemo = restoreDemo && authResult.status === 'rejected'
            && (authResult.reason instanceof StartupTimeoutError || /offline|network request failed|failed to fetch/i.test(authResult.reason?.message ?? ''));
          setDemo(restoreDemo);
          pauseRefresh.current = restoreDemo || authResult.status === 'rejected';
        }
        setD(saved.disclaimer === '1');
        setO(saved.onboarded === '1');
      } else {
        setLocalError(localResult.reason instanceof StartupTimeoutError ? localResult.reason.message : 'Could not load your saved setup.');
      }
      if (authResult.status === 'fulfilled') {
        if (!authChanged) {
          currentAccount.current = authResult.value?.user.id;
          setSession(authResult.value);
        }
      } else if (!authChanged && !offlineDemo) {
        setAuthError(authResult.reason instanceof StartupTimeoutError || authResult.reason instanceof SecureStorageUnavailableError
          ? authResult.reason.message : 'Could not restore your sign-in session.');
      }
      // A rejected read must show a recoverable error, never an endless splash.
      setReady(true);
    })();
    return () => { active = false; unsubscribe(); };
  }, [clearPasswordRecovery, initializationAttempt]);

  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    const refreshWhenActive = (state: string | null | undefined) => {
      // A previous account must never silently reappear in a demo session.
      if (state !== 'active' || pauseRefresh.current) return;
      const revision = ++sessionRevision.current;
      void withStartupTimeout(getAuthSession({ restoring: true, timeout: 10000 }), 'Session refresh took too long.')
        .then(nextSession => {
          if (!active || revision !== sessionRevision.current) return;
          if (currentAccount.current !== nextSession?.user.id) clearPasswordRecovery();
          currentAccount.current = nextSession?.user.id;
          setSession(nextSession);
        }).catch(() => undefined);
    };
    // The initial restore already runs above. Refresh after returning from the
    // background; each protected request obtains a fresh Neon bearer token.
    const subscription = AppState.addEventListener('change', refreshWhenActive);
    return () => { active = false; subscription.remove(); };
  }, [clearPasswordRecovery]);

  useEffect(() => { currentAccount.current = session?.user.id; }, [session?.user.id]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setAccountDetailsError('');
      void retryAccountDetails();
    });
    return () => { active = false; };
  }, [retryAccountDetails]);

  const startDemo = async () => {
    if (currentAccount.current) return;
    // Stop pending foreground reads before awaiting storage. An explicit new
    // sign-in still takes precedence through the subscription above.
    const revision = ++sessionRevision.current;
    const paused = pauseRefresh.current;
    pauseRefresh.current = true;
    try {
      await withStartupTimeout(AsyncStorage.setItem('demo', '1'), 'Saving took too long. Please try again.');
      if (revision === sessionRevision.current && !currentAccount.current) setDemo(true);
    } catch (error) {
      if (revision === sessionRevision.current) pauseRefresh.current = paused;
      throw error;
    }
  };
  const leaveDemo = async () => { await withStartupTimeout(AsyncStorage.removeItem('demo'), 'Saving took too long. Please try again.'); setDemo(false); };
  const signOut = async () => {
    await accountSignOut();
    await withStartupTimeout(AsyncStorage.removeItem('demo'), 'Saving took too long. Please try again.');
    setDemo(false);
    clearPasswordRecovery();
  };
  const finishAccountDeletion = async (expectedAccountId?: string) => {
    const accountId = expectedAccountId ?? currentAccount.current;
    const previous = deletionCleanup.current;
    const changed = () => Object.assign(new Error('Your previous account was deleted. Your current account and local data have been preserved.'), { code: 'DELETED_ACCOUNT_CHANGED', deletedAccountId: accountId });
    if (accountId && currentAccount.current && currentAccount.current !== accountId) throw changed();
    if (previous && previous.accountId !== accountId && previous.pending) throw changed();
    let operation = previous && previous.accountId === accountId ? previous.promise : undefined;
    if (!operation) {
      // The server has revoked this session. A foreground refresh returning
      // null would unmount Settings and lose its cleanup retry while writes
      // are paused. A published deletion or a new login resumes refreshes.
      const revision = ++sessionRevision.current;
      const wasPaused = pauseRefresh.current;
      pauseRefresh.current = true;
      const promise = (async () => {
        const { clearDeletedAccountLocalData } = await import('./accountDeletion');
        if (accountId && currentAccount.current && currentAccount.current !== accountId) throw changed();
        await clearDeletedAccountLocalData(accountId);
        currentAccount.current = undefined;
        sessionRevision.current++;
        setSession(null);
        setRestoredAccountId(undefined);
        setDemo(false); setD(false); setO(false); clearPasswordRecovery();
        setOnboardingPreviewActive(false);
        setAccountDetailsError('');
        setAccountDataVersion(value => value + 1);
        publishAccountDeletion();
      })();
      const current: { accountId?: string; promise: Promise<void>; pending: boolean } = { accountId, promise, pending: true };
      deletionCleanup.current = current;
      void promise.then(() => { current.pending = false; }, error => {
        if (deletionCleanup.current === current) deletionCleanup.current = null;
        // A different account can acquire the native session before the
        // provider sees it. In that case cleanup never paused persistence.
        if (error?.code === 'DELETED_ACCOUNT_CHANGED' && revision === sessionRevision.current)
          pauseRefresh.current = wasPaused;
      });
      operation = promise;
    }
    await withStartupTimeout(operation, 'Your account was deleted, but clearing this device took too long. Please retry.');
  };
  const resetOnboarding = async () => { await withStartupTimeout(AsyncStorage.removeItem('onboarded'), 'Saving took too long. Please try again.'); setO(false); };
  const acceptDisclaimer = async () => { await withStartupTimeout(AsyncStorage.setItem('disclaimer', '1'), 'Saving took too long. Please try again.'); setD(true); };
  const finishOnboarding = async () => {
    if (!onboarded) {
      await withStartupTimeout(AsyncStorage.setItem('onboarded', '1'), 'Saving took too long. Please try again.');
      setO(true);
    }
    setOnboardingPreviewActive(false);
  };

  return <SessionCtx.Provider value={{ demo, startDemo, leaveDemo, signOut, resetOnboarding, ready, initializationError, retryInitialization, canContinueOffline, continueOffline, restoredAccountId, session, authConfigured, onboardingPreviewActive, disclaimerAccepted, onboarded, acceptDisclaimer, finishOnboarding, passwordRecovery, beginPasswordRecovery, takePasswordRecovery, clearPasswordRecovery, accountDetailsError, retryAccountDetails, finishAccountDeletion, accountDataVersion }}>{children}</SessionCtx.Provider>;
}
