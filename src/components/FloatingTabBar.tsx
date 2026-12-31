import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Keyboard, PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navigationLayout } from '../lib/navigation';
import { fonts, useTheme } from '../lib/theme';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useWorkspace } from '../lib/workspace';
import { useUiPreferences } from '../lib/uiPreferences';
import { NavigationPinned, useCollapsedNavigation } from '../lib/useNavigationVisibility';
import { tradeChrome, navigationMenu } from '../lib/tradeChrome';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type IconName = keyof typeof Ionicons.glyphMap;
const icons: Record<string, { outline: IconName; filled: IconName }> = {
  practice: { outline: 'stats-chart-outline', filled: 'stats-chart' },
  learn: { outline: 'school-outline', filled: 'school' },
  analyse: { outline: 'analytics-outline', filled: 'analytics' },
  top: { outline: 'trophy-outline', filled: 'trophy' },
  profile: { outline: 'person-outline', filled: 'person' },
};
const gestureStyle = Platform.OS === 'web' ? { touchAction: 'none' } as import('react-native').ViewStyle : {};
const padding = 8;
const railItemHeight = 62;
const railGap = 8;

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  const compact = width > height;
  const wide = width > navigationLayout.wideBreakpoint;
  const currentRailHeight = compact ? 48 : railItemHeight;
  const currentRailGap = compact ? 4 : railGap;
  const currentPadding = compact && !wide ? 2 : padding;
  const { colors } = useTheme();
  const { language } = useWorkspace();
  const am = language === 'am';
  const pinned = useContext(NavigationPinned);
  const display = useUiPreferences();
  const collapsed = useCollapsedNavigation();
  const hidden = chrome.active && (chrome.fullScreen || chrome.blocked);
  const [hint, setHint] = useState(false);
  const shownHint = useRef(false);
  const save = display.save;
  useEffect(() => {
    if (pinned || hidden || !display.loaded || display.navigationHintSeen || shownHint.current) return;
    shownHint.current = true;
    setHint(true);
    void save({ navigationHintSeen: true }).catch(() => undefined);
  }, [display.loaded, display.navigationHintSeen, hidden, pinned, save]);
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(false), 6500);
    return () => clearTimeout(timer);
  }, [hint]);
  const reveal = () => { setHint(false); navigationMenu.show(); };
  const gesture = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => !pinned && (collapsed ? -g.dy : g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderRelease: (_, g) => {
      if (collapsed && g.dy < -14) reveal();
      if (!collapsed && g.dy > 14) navigationMenu.hide();
      navigationMenu.hold('touch', false);
    },
    onPanResponderTerminate: () => navigationMenu.hold('touch', false),
  });
  const reducedMotion = useReducedMotion();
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

  useEffect(() => { if (keyboardVisible || hidden || pinned) navigationMenu.hide(); }, [keyboardVisible, hidden, pinned]);
  if (keyboardVisible || hidden) return null;
  if (collapsed) return <View pointerEvents="box-none" style={{ position: 'absolute', left: insets.left, right: wide ? undefined : insets.right, bottom: insets.bottom, zIndex: 25, alignItems: 'center' }}>
    <View {...gesture.panHandlers} style={gestureStyle}>
      <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ማውጫ አሳይ' : 'Show navigation'} onPress={reveal}
        style={{ height: navigationLayout.handleHeight, minWidth: 96, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
        <View style={{ height: 5, width: 52, backgroundColor: colors.sub, borderRadius: 4 }} />
        {hint && <Text maxFontSizeMultiplier={1.25} style={{ color: colors.primary, fontSize: 11, fontFamily: am ? fonts.ethiopic : fonts.bold }}>{am ? 'ወደ ላይ ያንሸራትቱ' : 'Swipe up for tabs'}</Text>}
      </Pressable>
    </View>
  </View>;
  return <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 30 }]}>
    {!pinned && <Pressable accessibilityLabel={am ? 'ማውጫ ዝጋ' : 'Dismiss navigation'} accessibilityRole="button" onPress={navigationMenu.hide} style={[StyleSheet.absoluteFill, { backgroundColor: '#07162B30' }]} />}
    <View pointerEvents="box-none" style={wide ? [styles.rail, { left: insets.left, paddingTop: insets.top, paddingBottom: insets.bottom }] : [styles.mobile, { bottom: insets.bottom + navigationLayout.dockBottomGap, left: insets.left + navigationLayout.dockSideGap, right: insets.right + navigationLayout.dockSideGap }]}>
    <View {...gesture.panHandlers} onTouchStart={() => navigationMenu.hold('touch', true)} onTouchEnd={() => navigationMenu.hold('touch', false)} onTouchCancel={() => navigationMenu.hold('touch', false)}
      onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)} style={[styles.dock, wide ? styles.railDock : styles.mobileDock, compact && (wide ? { gap: currentRailGap } : { height: navigationLayout.compactDockHeight, maxWidth: 320, padding: currentPadding })]}>
      {measuredWidth > 0 && selectedIndex >= 0 && <Animated.View pointerEvents="none" style={[styles.indicator, {
        left: currentPadding, top: currentPadding,
        width: wide ? measuredWidth - padding * 2 : slotWidth, height: wide ? currentRailHeight : compact ? currentRailHeight : navigationLayout.dockHeight - padding * 2,
        transform: wide ? [{ translateY: position }] : [{ translateX: position }],
      }]} />}
      {routes.map(route => {
        const focused = state.routes[state.index].key === route.key;
        const options = descriptors[route.key].options;
        const title = options.title || route.name;
        const icon = icons[route.name] ?? { outline: 'ellipse-outline', filled: 'ellipse' };
        return <Pressable key={route.key} onFocus={() => navigationMenu.hold('focus', true)} onBlur={() => navigationMenu.hold('focus', false)} accessibilityRole="tab" accessibilityLabel={options.tabBarAccessibilityLabel || title} accessibilityState={{ selected: focused }} aria-selected={focused} onPress={() => {
          navigationMenu.hide();
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }} onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} style={({ pressed }) => [styles.tab, wide ? styles.railTab : styles.mobileTab, compact && { minHeight: 48, height: currentRailHeight, gap: 1 }, { opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed && reducedMotion === false ? 0.94 : 1 }] }]}>
          <Ionicons name={focused ? icon.filled : icon.outline} size={compact ? 19 : 22} color={focused ? '#102039' : '#C4D1E6'} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={[styles.label, { color: focused ? '#102039' : '#C4D1E6', fontFamily: /[\u1200-\u139f]/.test(title) ? fonts.ethiopic : focused ? fonts.extraBold : fonts.medium }]}>{title}</Text>
        </Pressable>;
      })}
    </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  mobile: { position: 'absolute', alignItems: 'center', zIndex: 20 },
  rail: { position: 'absolute', top: 0, bottom: 0, left: 0, width: navigationLayout.railWidth, alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  dock: { ...gestureStyle, padding, backgroundColor: '#102039', borderRadius: 38, shadowColor: '#041128', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 15, elevation: 10 },
  mobileDock: { width: '100%', maxWidth: 390, height: navigationLayout.dockHeight, flexDirection: 'row' },
  railDock: { width: 88, gap: railGap },
  indicator: { position: 'absolute', left: padding, top: padding, backgroundColor: '#EAF1FF', borderRadius: 29 },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 48 },
  mobileTab: { flex: 1, minHeight: 54 },
  railTab: { height: railItemHeight },
  label: { fontSize: 10, lineHeight: 14, textAlign: 'center' },
});
