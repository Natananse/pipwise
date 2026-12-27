import { Tabs } from 'expo-router';
import React, { useSyncExternalStore } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { referenceColors as c } from '../../components/reference';
import { lightHaptic } from '../../lib/haptics';
import { navigationLayout } from '../../lib/navigation';
import { ThemeSurface } from '../../lib/theme';
import { tradeColors } from '../../lib/tradeTheme';
import { useWorkspace } from '../../lib/workspace';
import { tradeChrome } from '../../lib/tradeChrome';

export const unstable_settings = { anchor: 'practice' };
export default function TabsLayout() {
  const { t } = useWorkspace();
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  const wide = useWindowDimensions().width > navigationLayout.wideBreakpoint && !(chrome.active && chrome.fullScreen);
  // The sidebar margin sits outside each scene. Paint it even while the IME
  // hides the floating controls so the dark launch cover cannot show through.
  return <ThemeSurface tone="light"><View style={{ flex: 1, backgroundColor: chrome.active ? tradeColors.bg : c.bg }}>
  <Tabs backBehavior="initialRoute" tabBar={props => <FloatingTabBar {...props} />} screenListeners={{ tabPress: () => lightHaptic() }} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: c.bg, marginLeft: wide ? navigationLayout.railWidth : 0 }, tabBarStyle: { width: wide ? navigationLayout.railWidth : undefined } }}>
    <Tabs.Screen name="practice" options={{ title: t('Trade') }} />
    <Tabs.Screen name="learn" options={{ title: t('Learn') }} />
    <Tabs.Screen name="analyse" options={{ title: t('Analyse') }} />
    <Tabs.Screen name="top" options={{ title: t('Progress') }} />
    <Tabs.Screen name="profile" options={{ title: t('Profile') }} />
    <Tabs.Screen name="news" options={{ href: null }} />
  </Tabs></View></ThemeSurface>;
}
