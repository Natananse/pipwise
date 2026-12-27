import { isRunningInExpoGo } from 'expo';
import { AppState, TurboModuleRegistry } from 'react-native';
import type { AdPrivacyResult, SeasonAdResult } from './seasonAd';

// The native module isn't linked in Expo Go. Import it only on supported builds.
export const supportsSeasonAds = !isRunningInExpoGo();
type AdsSdk = typeof import('react-native-google-mobile-ads');
// The SDK calls getEnforcing at module evaluation. Metro reports a fatal
// exception before an import catch can recover on older native binaries.
function loadAdSdk(): Promise<AdsSdk> {
  if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) throw new Error('Ad services unavailable.');
  return import('react-native-google-mobile-ads');
}
const productionUnit = 'ca-app-pub-3677004432811896/2224876374';
const useLiveAds = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE === '1';
let consentUpdate: Promise<boolean> | undefined;
let initialization: Promise<unknown> | undefined;
let busy = false;
let formPending = false;

function waitFor<T>(task: Promise<T>, ms?: number, signal?: AbortSignal): Promise<T> {
  if (!ms && !signal) return task;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void;
  return new Promise<T>((resolve, reject) => {
    cancel = () => reject(new Error('Ad request cancelled'));
    if (ms) timer = setTimeout(() => reject(new Error('Ad service timed out')), ms);
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel);
    task.then(resolve, reject);
  }).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  });
}

// UMP cannot dismiss an open form programmatically. Stop waiting in the UI,
// but never start another presentation until the native callback arrives.
function waitForForm<T>(form: Promise<T>, signal?: AbortSignal) {
  formPending = true;
  return waitFor(form.finally(() => { formPending = false; }), 300000, signal);
}

// Refresh UMP once per launch. Defer any form, ad initialization and loading
// until the person actively chooses to watch. A failed refresh can be retried.
function updateConsent(sdk: AdsSdk) {
  consentUpdate ??= waitFor(sdk.AdsConsent.requestInfoUpdate(), 15000)
    .then(() => true)
    .catch(() => {
      consentUpdate = undefined;
      return false;
    });
  return consentUpdate;
}

export async function refreshAdConsent(): Promise<void> {
  if (!supportsSeasonAds) return;
  try {
    await updateConsent(await loadAdSdk());
  } catch {
    // Missing native code must not crash launch or unlock a season.
  }
}

export async function showAdPrivacyOptions(): Promise<AdPrivacyResult> {
  if (!supportsSeasonAds) return 'not-required';
  if (busy || formPending) return 'busy';
  busy = true;
  try {
    const sdk = await loadAdSdk();
    await updateConsent(sdk);
    const info = await waitFor(sdk.AdsConsent.getConsentInfo(), 15000);
    if (info.privacyOptionsRequirementStatus === 'NOT_REQUIRED') return 'not-required';
    if (info.privacyOptionsRequirementStatus !== 'REQUIRED' || AppState.currentState !== 'active') {
      return 'unavailable';
    }
    await waitForForm(sdk.AdsConsent.showPrivacyOptionsForm());
    return 'shown';
  } catch {
    return 'unavailable';
  } finally {
    busy = false;
  }
}

export async function showSeasonAd(onEarned: () => void, owner?: AbortSignal): Promise<SeasonAdResult> {
  if (!supportsSeasonAds) return 'unavailable';
  if (owner?.aborted || AppState.currentState !== 'active') return 'closed';
  if (busy || formPending) return 'busy';
  // A user leaving during a slow request must choose again, even if the app
  // is active by the time the next SDK callback arrives. Android also marks
  // PipWise backgrounded when the ad opens, so stop cancelling once showing.
  const request = new AbortController();
  const signal = request.signal;
  const cancel = () => request.abort();
  owner?.addEventListener('abort', cancel);
  const foreground = AppState.addEventListener('change', state => {
    if (state !== 'active') cancel();
  });
  busy = true;
  try {
    const sdk = await loadAdSdk();
    const refreshed = await waitFor(updateConsent(sdk), undefined, signal);
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    // On network failure UMP may still have a valid decision from a prior session.
    const info = refreshed
      ? await waitForForm(sdk.AdsConsent.loadAndShowConsentFormIfRequired(), signal)
      : await waitFor(sdk.AdsConsent.getConsentInfo(), 15000, signal);
    if (!info.canRequestAds) return 'unavailable';
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    initialization ??= waitFor(sdk.MobileAds().initialize(), 30000).catch(error => {
      initialization = undefined;
      throw error;
    });
    await waitFor(initialization, undefined, signal);
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    foreground.remove();
    return await presentAd(sdk, onEarned, signal);
  } catch {
    return signal?.aborted ? 'closed' : 'unavailable';
  } finally {
    foreground.remove();
    owner?.removeEventListener('abort', cancel);
    busy = false;
  }
}

// One user tap creates exactly one request. A close, click, impression or
// successful show() alone never earns anything. Credit immediately on reward
// but keep the controller busy until the native fullscreen view is dismissed.
function presentAd(sdk: AdsSdk, onEarned: () => void, signal?: AbortSignal): Promise<SeasonAdResult> {
  const { AdEventType, RewardedAd, RewardedAdEventType, TestIds } = sdk;
  const ad = RewardedAd.createForAdRequest(useLiveAds ? productionUnit : TestIds.REWARDED, {
    requestNonPersonalizedAdsOnly: true,
  });
  return new Promise(resolve => {
    let showing = false;
    let earned = false;
    let finished = false;
    let timer = setTimeout(fail, 20000);
    const appState = AppState.addEventListener('change', state => {
      if (!showing) {
        if (state !== 'active') cancel();
        return;
      }
      // Retain both the presentation lock and the SDK reward listener while
      // another Activity is on top. Restart the watchdog on return to PipWise.
      clearTimeout(timer);
      if (state === 'active') timer = setTimeout(fail, 300000);
    });

    function finish(result: 'closed' | 'unavailable') {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      appState.remove();
      signal?.removeEventListener('abort', cancel);
      resolve(earned ? 'earned' : result);
      ad.destroy();
    }
    function fail() { finish('unavailable'); }
    function cancel() { if (!showing) finish('closed'); }

    signal?.addEventListener('abort', cancel);
    try {
      ad.addAdEventListener(AdEventType.ERROR, fail);
      ad.addAdEventListener(AdEventType.CLOSED, () => finish('closed'));
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        if (!showing || earned || finished) return;
        earned = true;
        onEarned();
      });
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        if (finished || showing) return;
        if (signal?.aborted || AppState.currentState !== 'active') return cancel();
        showing = true;
        clearTimeout(timer);
        timer = setTimeout(fail, 300000);
        try {
          void ad.show().catch(fail);
        } catch {
          fail();
        }
      });
      ad.load();
    } catch {
      fail();
    }
  });
}
