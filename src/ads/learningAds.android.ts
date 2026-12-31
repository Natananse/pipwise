import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import { AppState, TurboModuleRegistry } from 'react-native';
import type { AdPrivacyResult, BonusAdResult, NativePlacement } from './learningAds';

const config = Constants.expoConfig?.extra?.ads;
const mode = process.env.EXPO_PUBLIC_ADMOB_MODE;
const enabled = mode === config?.mode && (mode === 'test' ||
  (mode === 'production' && !__DEV__ && !!config?.nativeUnit && !!config?.rewardedUnit));
// Importing this library eagerly calls getEnforcing, which can be fatal in
// Expo Go, an ad-free binary or a binary built against an older SDK.
export const supportsLearningAds = enabled && !isRunningInExpoGo() &&
  ['', 'Consent', 'Native', 'Rewarded', 'Pool', 'IconAd', 'SwipeableInterstitialAd',
    'AppOpen', 'Interstitial', 'PictureInPicture', 'RewardedInterstitial'].every(
    suffix => !!TurboModuleRegistry.get('RNGoogleMobileAds' + suffix + 'Module')) &&
  !!TurboModuleRegistry.get('RNAppModule');
type AdsSdk = typeof import('react-native-google-mobile-ads');
function loadAdSdk(): Promise<AdsSdk> {
  return import('react-native-google-mobile-ads');
}
const invalidators = new Set<() => void>();
export function onPrivacyChange(invalidate: () => void) {
  invalidators.add(invalidate);
  return () => { invalidators.delete(invalidate); };
}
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

// Refresh UMP once per launch. Wait until an eligible Learn placement for
// the required consent form and any ad initialization.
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
  if (!supportsLearningAds) return;
  try {
    await updateConsent(await loadAdSdk());
  } catch {
    // An offline consent refresh can be retried on Learn.
  }
}

export async function showAdPrivacyOptions(): Promise<AdPrivacyResult> {
  if (!supportsLearningAds) return 'not-required';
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
    invalidators.forEach(invalidate => invalidate());
    await waitForForm(sdk.AdsConsent.showPrivacyOptionsForm());
    return 'shown';
  } catch {
    return 'unavailable';
  } finally {
    busy = false;
  }
}

async function prepareAds(sdk: AdsSdk, signal: AbortSignal) {
  const refreshed = await waitFor(updateConsent(sdk), undefined, signal);
  if (signal.aborted || AppState.currentState !== 'active') return false;
  const info = refreshed
    ? await waitForForm(sdk.AdsConsent.loadAndShowConsentFormIfRequired(), signal)
    : await waitFor(sdk.AdsConsent.getConsentInfo(), 15000, signal);
  if (!info.canRequestAds || signal.aborted || AppState.currentState !== 'active') return false;
  // Timeouts release the UI, but never start another concurrent native initialization.
  initialization ??= sdk.MobileAds().initialize().catch(error => {
    initialization = undefined;
    throw error;
  });
  await waitFor(initialization, 30000, signal);
  return !signal.aborted && AppState.currentState === 'active';
}

export async function loadLearnAd(signal: AbortSignal): Promise<NativePlacement | null> {
  if (!supportsLearningAds || signal.aborted || busy || formPending || AppState.currentState !== 'active') return null;
  busy = true;
  try {
    const sdk = await loadAdSdk();
    if (!await prepareAds(sdk, signal)) return null;
    const task = sdk.NativeAd.createForAdRequest(mode === 'test' ? sdk.TestIds.NATIVE : config.nativeUnit, {
      requestNonPersonalizedAdsOnly: true,
      startVideoMuted: true,
      adChoicesPlacement: sdk.NativeAdChoicesPlacement.TOP_RIGHT,
    });
    try {
      const ad = await waitFor(task, 20000, signal);
      if (!signal.aborted && AppState.currentState === 'active') return { sdk, ad };
      ad.destroy();
    } catch {
      // The SDK doesn't cancel in-flight native loads. Release late inventory.
      void task.then(ad => ad.destroy(), () => {});
    }
  } catch {
    // No fill, missing consent or offline. Learn stays fully available.
  } finally {
    busy = false;
  }
  return null;
}

export async function showBonusAd(onEarned: () => void, owner?: AbortSignal): Promise<BonusAdResult> {
  if (!supportsLearningAds) return 'unavailable';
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
    if (!await prepareAds(sdk, signal)) return signal.aborted ? 'closed' : 'unavailable';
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
function presentAd(sdk: AdsSdk, onEarned: () => void, signal?: AbortSignal): Promise<BonusAdResult> {
  const { AdEventType, RewardedAd, RewardedAdEventType, TestIds } = sdk;
  const ad = RewardedAd.createForAdRequest(mode === 'test' ? TestIds.REWARDED : config.rewardedUnit, {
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
