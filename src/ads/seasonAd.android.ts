import { isRunningInExpoGo } from 'expo';
import { AppState } from 'react-native';
import type { AdPrivacyResult, SeasonAdResult } from './seasonAd';

// The native module isn't linked in Expo Go. Import it only on supported builds.
export const supportsSeasonAds = !isRunningInExpoGo();
type AdsSdk = typeof import('react-native-google-mobile-ads');
const productionUnit = 'ca-app-pub-3677004432811896/2224876374';
const useLiveAds = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE === '1';
let consentUpdate: Promise<boolean> | undefined;
let initialization: Promise<unknown> | undefined;
let busy = false;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Ad service timed out')), ms);
    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

// Refresh UMP once per launch. Defer any form, ad initialization and loading
// until the person actively chooses to watch. A failed refresh can be retried.
function updateConsent(sdk: AdsSdk) {
  consentUpdate ??= withTimeout(sdk.AdsConsent.requestInfoUpdate(), 15000)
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
    await updateConsent(await import('react-native-google-mobile-ads'));
  } catch {
    // Missing native code must not crash launch or unlock a season.
  }
}

export async function showAdPrivacyOptions(): Promise<AdPrivacyResult> {
  if (!supportsSeasonAds) return 'not-required';
  if (busy) return 'busy';
  busy = true;
  try {
    const sdk = await import('react-native-google-mobile-ads');
    await updateConsent(sdk);
    const info = await sdk.AdsConsent.getConsentInfo();
    if (info.privacyOptionsRequirementStatus === 'NOT_REQUIRED') return 'not-required';
    if (info.privacyOptionsRequirementStatus !== 'REQUIRED' || AppState.currentState !== 'active') {
      return 'unavailable';
    }
    await sdk.AdsConsent.showPrivacyOptionsForm();
    return 'shown';
  } catch {
    return 'unavailable';
  } finally {
    busy = false;
  }
}

export async function showSeasonAd(onEarned: () => void, signal?: AbortSignal): Promise<SeasonAdResult> {
  if (!supportsSeasonAds) return 'unavailable';
  if (busy) return 'busy';
  busy = true;
  try {
    const sdk = await import('react-native-google-mobile-ads');
    const refreshed = await updateConsent(sdk);
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    // On network failure UMP may still have a valid decision from a prior session.
    const info = refreshed
      ? await sdk.AdsConsent.loadAndShowConsentFormIfRequired()
      : await sdk.AdsConsent.getConsentInfo();
    if (!info.canRequestAds) return 'unavailable';
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    initialization ??= sdk.MobileAds().initialize().catch(error => {
      initialization = undefined;
      throw error;
    });
    await withTimeout(initialization, 30000);
    if (signal?.aborted || AppState.currentState !== 'active') return 'closed';
    return await presentAd(sdk, onEarned, signal);
  } catch {
    return 'unavailable';
  } finally {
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

    function finish(result: 'closed' | 'unavailable') {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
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
