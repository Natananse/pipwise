import { router, useSegments } from 'expo-router';
import React, { useState } from 'react';
import { Platform, ScrollView, View, ViewStyle, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { money } from '../lib/market';
import { summary } from '../lib/simulator';
import { useDemoMarket } from '../lib/demoMarketProvider';
import { contentBottomPadding, floatingFooterBottom, navigationLayout, tabBarClearance } from '../lib/navigation';
import { responsiveLayout } from '../lib/responsiveLayout';
import { BalanceHeader } from './BalanceHeader';
import { useTheme } from '../lib/theme';
import { useWorkspace } from '../lib/workspace';
import { ErrorState, LoadingState } from './design';
import { ScreenSystemBars } from './ScreenSystemBars';

export const referenceColors = {
  bg: '#F4F8F5', white: '#FFFFFF', ink: '#202622', muted: '#62695F',
  // Retain legacy accent names so existing screens inherit the new palette.
  blue: '#006B50', green: '#006B50', red: '#B33F48', line: '#DDE8E1', purple: '#C7D8C3',
  charcoal: '#191D1B', mint: '#00DDA8', lemon: '#F5F749',
  action: '#006B50', onAction: '#FFFFFF', selection: '#E2F5EB', onSelection: '#202622',
};
const darkReference = {
  ...referenceColors, bg: '#0D1011', white: '#161A1B', ink: '#F4F3EF', muted: '#A3AAA7',
  blue: '#72E8B5', green: '#72E8B5', red: '#FF9DA5', line: '#2A3032', purple: '#29332D',
  selection: '#1C3026', onSelection: '#F4F3EF',
};
export function useReferenceColors() {
  const { colors } = useTheme();
  return colors.bg === colors.darkBg ? darkReference : referenceColors;
}
export function ReferenceHeader() {
  const insets = useSafeAreaInsets();
  const compact = responsiveLayout({ ...useWindowDimensions(), insets }).compactHeight;
  const { wallet, language } = useWorkspace();
  const am = language === 'am';
  const { quotes } = useDemoMarket();
  const portfolio = () => router.push('/portfolio');
  return <BalanceHeader equity={money(summary(wallet, quotes).equity)} am={am} compact={compact} topInset={insets.top}
    portfolioLabel={am ? 'የልምምድ ፖርትፎሊዮን ይመልከቱ' : 'View virtual portfolio'} onPortfolio={portfolio}
    actions={[
      { name: 'folder-open-outline', label: am ? 'ፖርትፎሊዮና የግብይት ታሪክ' : 'Portfolio and trade history', onPress: portfolio },
      { name: 'scan-outline', label: am ? 'ነጻ የግራፍ አሰልጣኝ ይክፈቱ' : 'Open free Chart coach', onPress: () => router.push('/chart-coach') },
    ]} />;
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
  const tabRoute = useSegments()[0] === '(tabs)';
  const [footerHeight, setFooterHeight] = useState(90);
  const landscape = dimensions.width > dimensions.height;
  const clearance = { bottomInset: insets.bottom, wide, tabRoute, landscape };
  const footerBottom = floatingFooterBottom(clearance);
  // Clip scrolling at the answer controls so no content peeks out beneath them.
  const dock = footer ? footerHeight + footerBottom
    : reserveDock && tabRoute && !wide ? tabBarClearance(insets.bottom, landscape) : 0;
  const paddingBottom = contentBottomPadding({ ...clearance, contentGap: compact ? 12 : wide ? 32 : 20, footerHeight: footer ? footerHeight : 0 });
  const { loaded, storageError } = useWorkspace();
  return <View style={{ flex: 1, backgroundColor: referenceColors.bg, paddingLeft: insets.left, paddingRight: insets.right }}>
    <ScreenSystemBars style={header === undefined ? 'light' : barStyle} navigationStyle={barStyle} backgroundColor={referenceColors.bg} />
    {header === undefined ? <ReferenceHeader /> : header ?? <View style={{ height: insets.top }} />}
    {!loaded ? <LoadingState /> : <ScrollView ref={scrollRef} style={{ marginBottom: dock }} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} automaticallyAdjustKeyboardInsets={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: compact ? 12 : 18, gap: compact ? 12 : 22, maxWidth: 1120, width: '100%', alignSelf: 'center', ...contentStyle, paddingBottom: paddingBottom - dock }}>{storageError ? <ErrorState message={storageError} /> : null}{children}</ScrollView>}
    {footer && <View onLayout={event => setFooterHeight(event.nativeEvent.layout.height)} style={{ position: 'absolute', left: insets.left, right: insets.right, bottom: footerBottom, backgroundColor: referenceColors.bg, borderTopWidth: 1, borderColor: referenceColors.line }}><View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: compact ? 8 : 12 }}>{footer}</View></View>}
  </View>;
}
