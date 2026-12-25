// Metro selects seasonAd.android.ts in Android builds. Web and iOS never load the SDK.
export type SeasonAdResult = 'earned' | 'closed' | 'unavailable' | 'busy';
export type AdPrivacyResult = 'shown' | 'not-required' | 'unavailable' | 'busy';

export const supportsSeasonAds: boolean = false;

export async function refreshAdConsent(): Promise<void> {}

export async function showAdPrivacyOptions(): Promise<AdPrivacyResult> {
  return 'not-required';
}

export async function showSeasonAd(_onEarned: () => void, _signal?: AbortSignal): Promise<SeasonAdResult> {
  return 'unavailable';
}
