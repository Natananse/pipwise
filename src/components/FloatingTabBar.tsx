import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navigationLayout } from '../lib/navigation';
import { fonts, useTheme } from '../lib/theme';
import { NavigationGlass, SelectionGlass, useSolidGlass } from './GlassMaterial';
import { useReducedMotion } from '../lib/useReducedMotion';
import { tradeChrome } from '../lib/tradeChrome';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type IconName = keyof typeof Ionicons.glyphMap;
const icons: Record<string, { outline: IconName; filled: IconName }> = {
  practice: { outline: 'stats-chart-outline', filled: 'stats-chart' },
  learn: { outline: 'school-outline', filled: 'school' },
  analyse: { outline: 'analytics-outline', filled: 'analytics' },
  top: { outline: 'trophy-outline', filled: 'trophy' },
  profile: { outline: 'person-outline', filled: 'person' },
};
const padding = 8;
const railItemHeight = 62;
const railGap = 8;
const inactiveInk = '#EFFDF5';

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  const compact = width > height;
  const wide = width > navigationLayout.wideBreakpoint;
  const currentRailHeight = compact ? 48 : railItemHeight;
  const currentRailGap = compact ? 4 : railGap;
  const currentPadding = compact && !wide ? 2 : padding;
  const reducedMotion = useReducedMotion();
  const solid = useSolidGlass();
  const { colors } = useTheme();
  const routes = state.routes.filter(route => route.name !== 'news');
  const selectedIndex = routes.findIndex(route => route.key === state.routes[state.index].key);
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const slotWidth = Math.max(0, measuredWidth - currentPadding * 2) / routes.length;
  const offset = wide ? selectedIndex * (currentRailHeight + currentRailGap) : selectedIndex * slotWidth;
  const [position] = useState(() => new Animated.Value(0));
  const previousLayout = useRef('');
  const [keyboardVisible, setKeyboardVisible] = useState(() => Platform.OS !== 'web' && Keyboard.isVisible());

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    const layout = `${wide}:${measuredWidth}`;
    // Snap on first layout/rotation and when motion is reduced or still unknown.
    if (reducedMotion !== false || previousLayout.current !== layout) {
      position.setValue(offset);
    } else {
      const animation = Animated.spring(position, {
        toValue: offset, stiffness: 340, damping: 30, mass: 0.85,
        useNativeDriver: Platform.OS !== 'web', isInteraction: false,
      });
      animation.start();
      previousLayout.current = layout;
      return () => animation.stop();
    }
    previousLayout.current = layout;
  }, [measuredWidth, offset, position, reducedMotion, wide]);

  // Only the keyboard and a deliberate full-screen chart displace the tabs.
  if (keyboardVisible || (chrome.active && chrome.fullScreen)) return null;
  return <View pointerEvents="box-none" style={wide
    ? [styles.rail, { left: insets.left, paddingTop: insets.top + (compact ? 4 : 20), paddingBottom: insets.bottom + (compact ? 4 : 20) }]
    : [styles.mobile, { bottom: insets.bottom + navigationLayout.dockBottomGap, left: insets.left + navigationLayout.dockSideGap, right: insets.right + navigationLayout.dockSideGap }]}>
    <View
      onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)} style={[styles.dock, wide ? styles.railDock : styles.mobileDock, compact && (wide ? { gap: currentRailGap } : { height: navigationLayout.compactDockHeight, maxWidth: 320, padding: currentPadding })]}>
      <NavigationGlass vertical={wide} solid={solid} />
      {measuredWidth > 0 && selectedIndex >= 0 && <Animated.View pointerEvents="none" style={[styles.indicator, {
        backgroundColor: colors.activeTab,
        left: currentPadding, top: currentPadding,
        width: wide ? measuredWidth - padding * 2 : slotWidth, height: wide ? currentRailHeight : compact ? currentRailHeight : navigationLayout.dockHeight - padding * 2,
        transform: wide ? [{ translateY: position }] : [{ translateX: position }],
      }]}><SelectionGlass solid={solid} /></Animated.View>}
      {routes.map(route => {
        const focused = state.routes[state.index].key === route.key;
        const options = descriptors[route.key].options;
        const title = options.title || route.name;
        const icon = icons[route.name] ?? { outline: 'ellipse-outline', filled: 'ellipse' };
        const ink = focused && measuredWidth > 0 ? colors.onActiveTab : inactiveInk;
        return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={options.tabBarAccessibilityLabel || title} accessibilityState={{ selected: focused }} aria-selected={focused} onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }} onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} style={({ pressed }) => [styles.tab, wide ? styles.railTab : styles.mobileTab, compact && { minHeight: 48, height: currentRailHeight, gap: 1 }, { opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed && reducedMotion === false ? 0.94 : 1 }] }]}>
          <Ionicons name={focused ? icon.filled : icon.outline} size={compact ? 20 : 23} color={ink} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={[styles.label, { color: ink, fontSize: compact || width < 360 ? 10 : 11, fontFamily: /[\u1200-\u139f]/.test(title) ? fonts.ethiopic : focused ? fonts.extraBold : fonts.semibold }]}>{title}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  mobile: { position: 'absolute', alignItems: 'center', zIndex: 20 },
  rail: { position: 'absolute', top: 0, bottom: 0, left: 0, width: navigationLayout.railWidth, alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  dock: { padding, backgroundColor: '#042E251A', borderRadius: 38, shadowColor: '#032E23', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.23, shadowRadius: 14, elevation: 10 },
  mobileDock: { width: '100%', maxWidth: 390, height: navigationLayout.dockHeight, flexDirection: 'row' },
  railDock: { width: 88, gap: railGap },
  indicator: { position: 'absolute', borderRadius: 29, shadowColor: '#001D12', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 5 },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 48 },
  mobileTab: { flex: 1, minHeight: 54 },
  railTab: { height: railItemHeight },
  label: { lineHeight: 15, textAlign: 'center' },
});
