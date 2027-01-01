import { Tabs } from 'expo-router';
import React, { useSyncExternalStore } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { lightHaptic } from '../../lib/haptics';
import { navigationLayout } from '../../lib/navigation';
import { useTheme, useTradeColors } from '../../lib/theme';
import { useWorkspace } from '../../lib/workspace';
import { tradeChrome } from '../../lib/tradeChrome';

export const unstable_settings = { anchor: 'practice' };
const subscribeToHydration = () => () => {};
const clientHydrated = () => true;
const serverHydrated = () => false;

export default function TabsLayout() {
  const { t } = useWorkspace();
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  const wide = useWindowDimensions().width > navigationLayout.wideBreakpoint && !(chrome.active && chrome.fullScreen);
  const { colors } = useTheme();
  const trade = useTradeColors();
  const backgroundColor = chrome.active ? trade.bg : colors.bg;
  // The server has no viewport. Keep the splash over the same empty tab area
  // until the browser can choose the rail, dock and matching screen layout.
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrated, serverHydrated);
  if (!hydrated) return null;
  return <View style={{ flex: 1, backgroundColor }}>
  <Tabs backBehavior="initialRoute" tabBar={props => <FloatingTabBar {...props} />} screenListeners={{ tabPress: () => lightHaptic() }} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor, marginLeft: wide ? navigationLayout.railWidth : 0 }, tabBarStyle: { width: wide ? navigationLayout.railWidth : undefined } }}>
    <Tabs.Screen name="practice" options={{ title: t('Trade') }} />
    <Tabs.Screen name="learn" options={{ title: t('Learn') }} />
    <Tabs.Screen name="analyse" options={{ title: t('Analyse') }} />
    <Tabs.Screen name="top" options={{ title: t('Progress') }} />
    <Tabs.Screen name="profile" options={{ title: t('Profile') }} />
    <Tabs.Screen name="news" options={{ href: null }} />
  </Tabs></View>;
}
