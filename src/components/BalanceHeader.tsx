import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import React, { memo, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { fonts } from '../lib/theme';
import { headerColors as c } from './headerColors';
import { GlassLens, useSolidGlass } from './GlassMaterial';

type Target = React.RefObject<React.ComponentRef<typeof View> | null>;
type HeaderAction = {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
};

// Only the painted background is sampled. The quote, icons and labels stay sharp.
const Backdrop = memo(function Backdrop({ target }: { target: Target }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return <BlurTargetView ref={target} pointerEvents="none" style={StyleSheet.absoluteFill}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    <Svg width="100%" height="100%" viewBox="0 0 390 88" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id + 'sky'} x1="0%" y1="0%" x2="100%" y2="45%">
          <Stop offset="0" stopColor="#0D6146" />
          <Stop offset=".44" stopColor={c.background} />
          <Stop offset="1" stopColor="#064330" />
        </LinearGradient>
        <LinearGradient id={id + 'swell'} x1="28%" y1="100%" x2="70%" y2="0%">
          <Stop offset="0" stopColor="#02281F" />
          <Stop offset=".55" stopColor="#07895C" />
          <Stop offset="1" stopColor="#9AF5BD" />
        </LinearGradient>
        <LinearGradient id={id + 'fold'} x1="5%" y1="30%" x2="100%" y2="70%">
          <Stop offset="0" stopColor="#129465" stopOpacity="0" />
          <Stop offset=".58" stopColor="#04503A" stopOpacity=".95" />
          <Stop offset="1" stopColor="#39BC81" stopOpacity=".44" />
        </LinearGradient>
      </Defs>
      <Rect width="390" height="88" fill={`url(#${id}sky)`} />
      <Path d="M-8 52 Q94 105 215 6 T405 8 V92 H-8Z" fill={`url(#${id}swell)`} opacity=".48" />
      <Path d="M40 96 C205 88 201 -26 334 -14 C227 -3 267 115 40 96Z" fill={`url(#${id}swell)`} />
      <Path d="M45 96 C205 88 201 -26 334 -14" fill="none" stroke="#CEFFE5" strokeOpacity=".46" />
      <Path d="M-5 88 C180 21 228 139 395 10 V90 H-5Z" fill={`url(#${id}fold)`} />
    </Svg>
  </BlurTargetView>;
});

export function BalanceHeader({ equity, am, topInset, compact, portfolioLabel, onPortfolio, actions }: {
  equity: string; am?: boolean; topInset: number; compact?: boolean;
  portfolioLabel: string; onPortfolio: () => void; actions: HeaderAction[];
}) {
  const target = useRef<React.ComponentRef<typeof View>>(null);
  const solid = useSolidGlass();
  const { width, fontScale } = useWindowDimensions();
  // The web server has no viewport. Keep the same icon tree during hydration.
  const [measured, setMeasured] = useState(Platform.OS !== 'web');
  const tight = !measured || width < 360 || fontScale > 1.15;
  const caption = am ? 'የልምምድ ሂሳብ ዋጋ' : 'Virtual equity';
  const space = compact && measured ? 5 : 8;
  return <View style={styles.header} onLayout={measured ? undefined : () => setMeasured(true)}>
    {!solid && <Backdrop target={target} />}
    <View style={[styles.row, { paddingTop: topInset + space, paddingBottom: space }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={portfolioLabel}
        accessibilityValue={{ text: caption + ' ' + equity }} onPress={onPortfolio}
        style={({ pressed }) => [styles.glass, styles.balance, tight && styles.tight, pressed && styles.pressed]}>
        <GlassLens target={target} solid={solid} />
        {!tight && <View style={styles.wallet}><Ionicons name="wallet-outline" size={19} color={c.ink} /></View>}
        <View style={styles.value}>
          <Text style={[styles.caption, am && { fontFamily: fonts.ethiopic }]}>{caption}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}
            style={[styles.amount, am && { fontFamily: fonts.ethiopic }]}>{equity}</Text>
        </View>
        <Ionicons name="chevron-forward" size={15} color={c.caption} />
      </Pressable>
      <View style={styles.actions}>
        {actions.map(({ name, label, onPress }) => <Pressable key={name} accessibilityRole="button"
          accessibilityLabel={label} onPress={onPress}
          style={({ pressed }) => [styles.glass, styles.action, pressed && styles.pressed]}>
          <GlassLens target={target} solid={solid} />
          <Ionicons name={name} size={22} color={c.ink} />
        </Pressable>)}
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  header: { backgroundColor: c.background, overflow: 'hidden' },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    paddingHorizontal: 16, width: '100%', maxWidth: 1160, alignSelf: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  glass: {
    overflow: 'hidden', borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: c.rim, borderTopColor: '#FFFFFFAA', borderBottomColor: '#C8FFE38A',
  },
  balance: { flexDirection: 'row', flexShrink: 1, gap: 10, minHeight: 56, paddingLeft: 9, paddingRight: 13, paddingVertical: 5 },
  tight: { paddingLeft: 16, gap: 6 },
  wallet: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#AEFFD32B', borderColor: '#D7FFE84D', borderWidth: 1,
  },
  value: { flexShrink: 1 },
  caption: { color: c.caption, fontFamily: fonts.semibold, fontSize: 11, lineHeight: 16 },
  amount: { color: c.ink, fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  action: { width: 48, height: 48 },
  pressed: { backgroundColor: '#A1F9D540', borderColor: c.ink },
});
