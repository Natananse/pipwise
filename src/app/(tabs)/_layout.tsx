import { Tabs } from 'expo-router';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, View, useWindowDimensions } from 'react-native';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { useUiPreferences } from '../../lib/uiPreferences';
import { NavigationPinned } from '../../lib/useNavigationVisibility';
import { lightHaptic } from '../../lib/haptics';
import { navigationLayout } from '../../lib/navigation';
import { useTheme } from '../../lib/theme';
import { useWorkspace } from '../../lib/workspace';
import { tradeChrome, navigationMenu } from '../../lib/tradeChrome';

export const unstable_settings = { anchor: 'practice' };
export default function TabsLayout() {
  const { t } = useWorkspace();
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  const wide = useWindowDimensions().width > navigationLayout.wideBreakpoint && !(chrome.active && chrome.fullScreen);
  const { colors: c } = useTheme();
  const display = useUiPreferences();
  const [reader, setReader] = useState(false);
  useEffect(() => {
    // React Native Web's screen-reader probe always resolves true. Web users
    // can focus the named handle with the keyboard or pin the dock in Settings.
    if (Platform.OS === 'web') return navigationMenu.hide;
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(v => { if (live) setReader(v); }).catch(() => undefined);
    const change = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => { live = false; change.remove(); navigationMenu.hide(); };
  }, []);
  const pinned = reader || !!display.alwaysShowNavigation;
  return <NavigationPinned.Provider value={pinned}><View style={{ flex: 1, backgroundColor: c.bg }}>
  <Tabs backBehavior="initialRoute" tabBar={props => <FloatingTabBar {...props} />} screenListeners={{ tabPress: () => lightHaptic() }} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: c.bg, marginLeft: wide && pinned ? navigationLayout.railWidth : 0 }, tabBarStyle: { width: wide ? navigationLayout.railWidth : undefined } }}>
    <Tabs.Screen name="practice" options={{ title: t('Trade') }} />
    <Tabs.Screen name="learn" options={{ title: t('Learn') }} />
    <Tabs.Screen name="analyse" options={{ title: t('Analyse') }} />
    <Tabs.Screen name="top" options={{ title: t('Progress') }} />
    <Tabs.Screen name="profile" options={{ title: t('Profile') }} />
    <Tabs.Screen name="news" options={{ href: null }} />
  </Tabs></View></NavigationPinned.Provider>;
}
