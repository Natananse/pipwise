import { Ionicons } from '@expo/vector-icons';
import { router, useSegments } from 'expo-router';
import React, { useId, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { money } from '../lib/market';
import { summary } from '../lib/simulator';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { contentBottomPadding, floatingFooterBottom, navigationLayout, tabBarClearance } from '../lib/navigation';
import { responsiveLayout } from '../lib/responsiveLayout';
import { useCollapsedNavigation } from '../lib/useNavigationVisibility';
import { useTheme } from '../lib/theme';
import { useWorkspace } from '../lib/workspace';
import { ErrorState, Icon, Label, LoadingState, Row } from './design';
import { ScreenSystemBars } from './ScreenSystemBars';

export const referenceColors = {
  bg: '#F6F8FC', white: '#FFFFFF', ink: '#102039', muted: '#51637C',
  blue: '#2459D3', green: '#137249', red: '#B53042', line: '#D4DDEC', purple: '#D4E3FF',
  charcoal: '#102039', mint: '#92B9FF', lemon: '#C7DAFF',
  heroStart: '#0D1C34', heroEnd: '#1B3963', selection: '#EAF1FF', onSelection: '#163E98',
  action: '#2459D3', onAction: '#FFFFFF',
};
const darkReference = {
  ...referenceColors, bg: '#091427', white: '#11213A', ink: '#F2F6FF', muted: '#B2C2D9',
  blue: '#95B9FF', green: '#5FDCAC', red: '#FF90A0', line: '#304563', purple: '#223C64',
  selection: '#1B3767', onSelection: '#D5E4FF',
};
export function useReferenceColors() {
  const { colors } = useTheme();
  return colors.bg === colors.darkBg ? darkReference : referenceColors;
}
export function ReferenceGradient({ style }: { style?: ViewStyle }) {
  const id = useId().replace(/:/g, '');
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: referenceColors.charcoal }, style]}><Svg width="100%" height="100%"><Defs><LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0" stopColor={referenceColors.heroStart} /><Stop offset="1" stopColor={referenceColors.heroEnd} /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`} /><Rect x="0" y="98%" width="100%" height="2%" fill={referenceColors.mint} opacity={0.5} /></Svg></View>;
}
export function CoinMark({ size = 26 }: { size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: referenceColors.lemon, borderWidth: 2, borderColor: referenceColors.charcoal, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: size - 8, height: size - 8, borderRadius: size / 2, borderWidth: 1, borderColor: '#7395CC', alignItems: 'center', justifyContent: 'center' }}><Label bold size={size * 0.5} color={referenceColors.charcoal}>$</Label></View></View>;
}
export function ReferenceHeader() {
  const insets = useSafeAreaInsets();
  const compact = responsiveLayout({ ...useWindowDimensions(), insets }).compactHeight;
  const { wallet, language } = useWorkspace();
  const am = language === 'am';
  const { quotes } = useDemoMarket();
  return <View style={{ paddingTop: insets.top + (compact ? 6 : 14), paddingBottom: compact ? 6 : 16, paddingHorizontal: 16, overflow: 'hidden' }}>
    <ReferenceGradient />
    <Row style={{ maxWidth: 1120, width: '100%', alignSelf: 'center', gap: 10, flexWrap: 'wrap' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={am ? "የልምምድ ፖርትፎሊዮን ይመልከቱ" : "View virtual portfolio"} onPress={() => router.push('/portfolio')} style={({ pressed }) => ({ minHeight: 48, borderRadius: 26, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#FFFFFF65', backgroundColor: '#FFFFFF16', opacity: pressed ? 0.65 : 1 })}><CoinMark /><Label size={15} bold color="white">{money(summary(wallet, quotes).equity).replace('$', '')}</Label></Pressable>
      <Row style={{ gap: 12 }}>
        <ReferenceRoundButton name="folder-open-outline" label={am ? "ፖርትፎሊዮና የግብይት ታሪክ" : "Portfolio and trade history"} onPress={() => router.push('/portfolio')} />
        <ReferenceRoundButton name="scan-outline" label={am ? "ነጻ የግራፍ አሰልጣኝ ይክፈቱ" : "Open free Chart coach"} onPress={() => router.push('/chart-coach')} />
      </Row>
    </Row>
  </View>;
}
export function ReferenceRoundButton({ name, label, onPress }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ height: 48, width: 48, borderRadius: 24, borderWidth: 1, borderColor: '#FFFFFF65', backgroundColor: '#FFFFFF16', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}><Icon name={name} size={22} color="white" /></Pressable>;
}
export function ReferenceCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const referenceColors = useReferenceColors();
  return <View style={[{ backgroundColor: referenceColors.white, borderRadius: 24, borderWidth: 1, borderColor: referenceColors.line, padding: 20, gap: 16 }, style]}>{children}</View>;
}
type ReferenceScreenProps = {
  children: React.ReactNode;
  header?: React.ReactNode;
  contentStyle?: ViewStyle;
  footer?: React.ReactNode;
  scrollRef?: React.Ref<React.ElementRef<typeof ScrollView>>;
  reserveDock?: boolean;
};
export function ReferenceScreen(props: ReferenceScreenProps) {
  return <ReferenceScreenBody {...props} />;
}
function ReferenceScreenBody({ children, header, contentStyle, footer, scrollRef, reserveDock }: ReferenceScreenProps) {
  const insets = useSafeAreaInsets(); const dimensions = useWindowDimensions(); const wide = dimensions.width > navigationLayout.wideBreakpoint;
  const compact = responsiveLayout({ ...dimensions, insets }).compactHeight;
  const referenceColors = useReferenceColors();
  const barStyle = referenceColors === darkReference ? 'light' : 'dark';
  const collapsed = useCollapsedNavigation();
  const tabRoute = useSegments()[0] === '(tabs)';
  const [footerHeight, setFooterHeight] = useState(90);
  const dock = reserveDock && tabRoute && !wide ? tabBarClearance(insets.bottom, dimensions.width > dimensions.height, collapsed) : 0;
  const clearance = { bottomInset: insets.bottom, wide, tabRoute, collapsed };
  const paddingBottom = contentBottomPadding({ ...clearance, contentGap: compact ? 12 : wide ? 32 : 20, footerHeight: footer ? footerHeight : 0 });
  const { loaded, storageError } = useWorkspace();
  return <View style={{ flex: 1, backgroundColor: referenceColors.bg, paddingLeft: insets.left, paddingRight: insets.right }}>
    <ScreenSystemBars style={header === undefined ? 'light' : barStyle} navigationStyle={barStyle} backgroundColor={referenceColors.bg} />
    {header === undefined ? <ReferenceHeader /> : header ?? <View style={{ height: insets.top }} />}
    {!loaded ? <LoadingState /> : <ScrollView ref={scrollRef} style={{ marginBottom: dock }} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} automaticallyAdjustKeyboardInsets={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: compact ? 12 : 18, gap: compact ? 12 : 22, maxWidth: 1120, width: '100%', alignSelf: 'center', ...contentStyle, paddingBottom: paddingBottom - dock }}>{storageError ? <ErrorState message={storageError} /> : null}{children}</ScrollView>}
    {footer && <View onLayout={event => setFooterHeight(event.nativeEvent.layout.height)} style={{ position: 'absolute', left: insets.left, right: insets.right, bottom: floatingFooterBottom(clearance), backgroundColor: referenceColors.bg, borderTopWidth: 1, borderColor: referenceColors.line }}><View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: compact ? 8 : 12 }}>{footer}</View></View>}
  </View>;
}
