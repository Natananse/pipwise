import React, { useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Label } from '../components/design';
import { useReferenceColors } from '../components/reference';
import { loadLearnAd, onPrivacyChange, type NativePlacement } from './learningAds';

// This component stays mounted while Learn is blurred. A focus change can
// hide a loaded creative or cancel a pending load, never refresh inventory.
export function CompletedChapters({ active, titles, am }: {
  active: boolean; titles: string[]; am: boolean;
}) {
  const c = useReferenceColors();
  const visible = active && titles.length >= 2;
  const [placement, setPlacement] = useState<NativePlacement | null>(null);
  const attempted = useRef(false);
  useEffect(() => {
    if (!visible || attempted.current) return;
    const owner = new AbortController();
    // Let a Strict Mode setup/cleanup pair settle before issuing a request.
    void Promise.resolve().then(async () => {
      if (owner.signal.aborted) return;
      attempted.current = true;
      const result = await loadLearnAd(owner.signal);
      if (owner.signal.aborted) result?.ad.destroy();
      else if (result) setPlacement(result);
    });
    return () => owner.abort();
  }, [visible]);
  useEffect(() => {
    if (!placement) return;
    const invalidate = () => setPlacement(null);
    const unsubscribe = onPrivacyChange(invalidate);
    const expiry = setTimeout(invalidate, 55 * 60 * 1000);
    return () => {
      unsubscribe();
      clearTimeout(expiry);
      placement.ad.destroy();
    };
  }, [placement]);

  if (!visible || !placement) return null;
  const { ad, sdk: { NativeAdView, NativeMediaView, NativeAsset, NativeAssetType: Asset } } = placement;
  const summary = (title: string) => <View style={{ gap: 4, paddingVertical: 16 }}>
    <Label size={13} color={c.muted}>{am ? 'የተጠናቀቀ ምዕራፍ' : 'Completed chapter'}</Label>
    <Label bold color={c.ink}>{title}</Label>
  </View>;
  // Append the entire, non-interactive recap below the course. No buttons
  // move when inventory arrives. Keep the upper right free for AdChoices.
  return <View style={{ gap: 16 }}>
    {summary(titles[titles.length - 2])}
    <NativeAdView nativeAd={ad} style={{ padding: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.white }}>
      <View style={{ minHeight: 34, paddingRight: 44 }}>
        <Text style={{ alignSelf: 'flex-start', minWidth: 24, minHeight: 20, textAlign: 'center', fontSize: 14, fontWeight: '700', borderWidth: 1, borderColor: c.muted, color: c.ink }}>
          {am ? 'ማስታወቂያ' : 'Ad'}
        </Text>
      </View>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {!!ad.icon?.url && <NativeAsset assetType={Asset.ICON}>
            <Image source={{ uri: ad.icon.url }} style={{ width: 44, height: 44 }} />
          </NativeAsset>}
          <View style={{ flex: 1 }}>
            <NativeAsset assetType={Asset.HEADLINE}><Text style={{ color: c.ink, fontWeight: '700', fontSize: 17 }}>{ad.headline}</Text></NativeAsset>
            {!!ad.advertiser && <NativeAsset assetType={Asset.ADVERTISER}><Text style={{ color: c.muted }}>{ad.advertiser}</Text></NativeAsset>}
          </View>
        </View>
        <NativeMediaView style={{ width: '100%', aspectRatio: 16 / 9, minHeight: 144 }} />
        {!!ad.body && <NativeAsset assetType={Asset.BODY}><Text style={{ color: c.ink }}>{ad.body}</Text></NativeAsset>}
        {!!ad.callToAction && <NativeAsset assetType={Asset.CALL_TO_ACTION}>
          <Text style={{ fontWeight: '700', textAlign: 'center', color: c.onAction, padding: 14, backgroundColor: c.action }}>{ad.callToAction}</Text>
        </NativeAsset>}
      </View>
    </NativeAdView>
    {summary(titles[titles.length - 1])}
  </View>;
}
