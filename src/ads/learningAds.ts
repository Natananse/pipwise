// Metro selects learningAds.android.ts only in Android bundles.
export type BonusAdResult = 'earned' | 'closed' | 'unavailable' | 'busy';
export type AdPrivacyResult = 'shown' | 'not-required' | 'unavailable' | 'busy';
export type NativePlacement = {
  sdk: typeof import('react-native-google-mobile-ads');
  ad: import('react-native-google-mobile-ads').NativeAd;
};

export const supportsLearningAds: boolean = false;

export async function refreshAdConsent(): Promise<void> {}

export async function showAdPrivacyOptions(): Promise<AdPrivacyResult> {
  return 'not-required';
}

export async function showBonusAd(_onEarned: () => void, _signal?: AbortSignal): Promise<BonusAdResult> {
  return 'unavailable';
}

export async function loadLearnAd(_signal: AbortSignal): Promise<NativePlacement | null> {
  return null;
}

export function onPrivacyChange(_invalidate: () => void) {
  return () => {};
}
