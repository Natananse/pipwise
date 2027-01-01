import { NotoSansEthiopic_500Medium } from '@expo-google-fonts/noto-sans-ethiopic/500Medium';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { refreshAdConsent } from '../ads/learningAds';
import { pendingCode, rememberCode } from '../lib/pendingPuzzle';
import { Slot, useRouter, useSegments, useGlobalSearchParams } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LaunchSplash } from '../components/LaunchSplash';
import { AndroidNavigationBar } from '../components/ScreenSystemBars';
import { WelcomeArtwork } from '../components/WelcomeArtwork';
import { AppButton, Label } from '../components/design';
import { hasCompleteOnboardingAnswers } from '../lib/onboarding';
import { SessionProvider, useSession } from '../lib/session';
import { startupRedirect } from '../lib/startup';
import { ThemeProvider, ThemeSurface } from '../lib/theme';
import { CURRENT_ONBOARDING_VERSION, restoreWorkspace, WorkspaceProvider, useWorkspace } from '../lib/workspace';
import { learnerScope, type RestoredLearner } from '../lib/learnerStorage';
import { withStartupTimeout } from '../lib/startupTasks';
import { BackupBoundary } from '../lib/backupBoundary';
import { resumeProgressSync } from '../lib/backupStorage';
import { LearnerProvider } from '../lib/learnerRecords';
import { VirtualChallengeProvider } from '../lib/virtualChallengeProvider';
import { DemoMarketProvider, useDemoMarketStatus } from '../lib/demoMarketProvider';
import { resumePersistenceAfterAccountDeletion } from '../lib/persistence';
import { OrientationCoordinator, OrientationScope, PortraitRouteGuard, PortraitStartupGate } from '../components/OrientationCoordinator';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Guard({ fontsReady, restoreError, retryRestore }: { fontsReady: boolean; restoreError: string; retryRestore: () => void }) {
  const { ready, initializationError, retryInitialization, canContinueOffline, continueOffline, session, demo, onboarded, disclaimerAccepted, onboardingPreviewActive, passwordRecovery } = useSession();
  const { loaded, language, preferences, onboardingVersion, initializationError: workspaceError, retryInitialization: retryWorkspace } = useWorkspace();
  const { ready: demoPricesReady, initializationError: demoPricesError, retryInitialization: retryDemoPrices } = useDemoMarketStatus();
  const [splashFinished, setSplashFinished] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const finishSplash = useCallback(() => setSplashFinished(true), []);
  const top = useSegments()[0] as string | undefined;
  const router = useRouter();
  const { code, start } = useGlobalSearchParams();
  const finishingAuth = top === 'auth-callback' || top === 'reset-password';
  const error = restoreError || workspaceError || demoPricesError || (finishingAuth && canContinueOffline ? '' : initializationError);
  const offerDemo = canContinueOffline && loaded && demoPricesReady && !restoreError && !workspaceError && !demoPricesError;
  const hasCurrentSetup = onboardingVersion >= CURRENT_ONBOARDING_VERSION;
  const resourcesReady = fontsReady && ready && loaded && demoPricesReady && !error;
  const redirect = resourcesReady ? startupRedirect({ onboarded: onboarded && !onboardingPreviewActive, answersComplete: hasCurrentSetup && hasCompleteOnboardingAnswers(preferences), disclaimerAccepted, authenticated: !!session || demo, top, passwordRecovery, start }) : null;

  useEffect(() => {
    if (top === 'puzzle' && (redirect || !resourcesReady)) rememberCode(code);
    if (redirect) { router.replace(redirect); return; }
    if (!resourcesReady || top !== '(tabs)' || finishingAuth || passwordRecovery || onboardingPreviewActive || !(session || demo)) return;
    let active = true;
    void pendingCode().then(id => {
      if (active && id) router.replace({ pathname: '/puzzle', params: { code: id } });
    });
    return () => { active = false; };
  }, [code, demo, finishingAuth, onboardingPreviewActive, passwordRecovery, redirect, resourcesReady, router, session, top]);
  useEffect(() => {
    // The JS splash is already mounted; font loading must not trap the native icon.
    if (laidOut) SplashScreen.hide();
  }, [laidOut]);

  const covered = !resourcesReady || !splashFinished || !!redirect;
  return <View style={{ flex: 1, backgroundColor: '#0C100F' }} onLayout={() => setLaidOut(true)}>
    <OrientationScope startupCovered={covered} setupComplete={onboarded && hasCurrentSetup && hasCompleteOnboardingAnswers(preferences)} onboardingPreviewActive={onboardingPreviewActive} />
    <View style={{ flex: 1 }} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} aria-hidden={covered}><PortraitRouteGuard required={top === 'onboarding'}><Slot /></PortraitRouteGuard></View>
    {covered && <View style={StyleSheet.absoluteFill}><ThemeSurface tone="dark" systemBars><PortraitStartupGate>
      {fontsReady && error ? <SafeAreaView style={{ flex: 1, backgroundColor: '#0C100F' }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center', gap: 20 }}>
          <WelcomeArtwork compact reducedMotion />
          <Label bold size={24} style={{ textAlign: 'center' }}>Let’s get you back in.</Label>
          <View accessibilityRole="alert"><Label muted style={{ textAlign: 'center' }}>{error} Your saved data has not been cleared.</Label></View>
          <AppButton label="Try again" onPress={() => { retryInitialization(); retryWorkspace(); retryDemoPrices(); retryRestore(); }} />
          {offerDemo && <>
            <AppButton label="Practice offline" variant="secondary" onPress={continueOffline} />
            <Label muted size={12} style={{ textAlign: 'center' }}>Use this device’s demo trades and lessons. We’ll retry sign-in the next time you open the app.</Label>
          </>}
        </ScrollView>
      </SafeAreaView> : splashFinished ? <View style={{ flex: 1, backgroundColor: '#0C100F' }} /> : <LaunchSplash fontsReady={fontsReady} resourcesReady={resourcesReady && !redirect} language={language} onComplete={finishSplash} />}
    </PortraitStartupGate></ThemeSurface></View>}
  </View>;
}

export default function Root() {
  const top = useSegments()[0] as string | undefined;
  const publicPage = top === 'privacy-policy' || top === 'delete-account';
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, NotoSansEthiopic_500Medium, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const [fontFallback, setFontFallback] = useState(false);
  useEffect(() => { void refreshAdConsent(); }, []);
  useEffect(() => {
    if (fontsLoaded || fontError) return;
    const fallback = setTimeout(() => setFontFallback(true), 5000);
    return () => clearTimeout(fallback);
  }, [fontError, fontsLoaded]);
  return <SafeAreaProvider><ThemeProvider><SessionProvider>
    <AndroidNavigationBar />
    <OrientationCoordinator publicPage={publicPage} />
    <AccountWorkspace fontsReady={fontsLoaded || !!fontError || fontFallback} publicPage={publicPage} />
  </SessionProvider></ThemeProvider></SafeAreaProvider>;
}

function AccountWorkspace({ fontsReady, publicPage }: { fontsReady: boolean; publicPage: boolean }) {
  const { accountDataVersion, session } = useSession();
  // Navigation during a timed-out erase must not resume writes before the
  // physical cleanup completes and advances the account-data generation.
  useEffect(() => { resumePersistenceAfterAccountDeletion(); }, [accountDataVersion]);
  // Public pages never wait for a saved wallet, onboarding, or an Auth response.
  if (publicPage) return <View style={{ flex: 1 }} onLayout={() => SplashScreen.hide()}><Slot /></View>;
  const storageScope = session ? learnerScope(session.user.id) : 'demo';
  // Unmount every screen carrying local state before loading another learner.
  return <BackupBoundary key={storageScope + ':' + accountDataVersion} owner={session?.user.id}>
    <ScopedWorkspace storageScope={storageScope} fontsReady={fontsReady} />
  </BackupBoundary>;
}

function ScopedWorkspace({ fontsReady, storageScope }: { fontsReady: boolean; storageScope: string }) {
  const { ready, restoredAccountId, initializationError, canContinueOffline } = useSession();
  const [restored, setRestored] = useState<RestoredLearner | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const retryRestore = () => { setRestored(null); setRestoreError(''); setAttempt(value => value + 1); };
  const canLoad = ready && (!initializationError || canContinueOffline);
  useEffect(() => {
    if (!canLoad) return;
    let active = true;
    const message = 'Could not restore your saved workspace and prices. Please retry.';
    void withStartupTimeout(resumeProgressSync(storageScope).then(() => restoreWorkspace(storageScope, restoredAccountId)), message)
      .then(data => { if (active) setRestored(data); })
      .catch(() => { if (active) setRestoreError(message); });
    return () => { active = false; };
  }, [attempt, canLoad, restoredAccountId, storageScope]);
  return <DemoMarketProvider storageScope={storageScope} restored={restored}><WorkspaceProvider storageScope={storageScope} restored={restored}>
    <LearnerProvider><VirtualChallengeProvider>
      <Guard fontsReady={fontsReady} restoreError={restoreError} retryRestore={retryRestore} />
    </VirtualChallengeProvider></LearnerProvider>
  </WorkspaceProvider></DemoMarketProvider>;
}
