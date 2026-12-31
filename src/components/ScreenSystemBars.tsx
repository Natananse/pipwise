import { NavigationBar, setVisibilityAsync } from 'expo-navigation-bar';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useSyncExternalStore } from 'react';
import { AppState, Dimensions, Keyboard, Platform } from 'react-native';
import { createSystemBarOverrides } from '../lib/systemBarOverrides';
import { tradeChrome } from '../lib/tradeChrome';

type IconStyle = 'light' | 'dark';
type Props = { style: IconStyle; navigationStyle?: IconStyle; backgroundColor: string; immersive?: boolean };
const startupCovers = createSystemBarOverrides();
const noServerCover = () => false;

/** Stay mounted across route changes. SDK 58 hides navigationBars() with
 * BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE, including React Native modal windows.
 * Android controls swipe duration. Never observe or counter a transient reveal. */
export function AndroidNavigationBar() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let screen = Dimensions.get('screen');
    let frame: number | undefined;
    const restore = () => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (AppState.currentState !== 'active' || Keyboard.isVisible()) return;
        // SDK 58's component and setHidden cache the last requested boolean.
        // A restored window can have lost it. Only this compatibility call
        // re-applies the same value to native without flashing the bar first.
        void setVisibilityAsync('hidden').catch(() => undefined);
      });
    };
    const subscriptions = [
      AppState.addEventListener('change', state => { if (state === 'active') restore(); }),
      AppState.addEventListener('focus', restore), // Return from a picker or dialog.
      Keyboard.addListener('keyboardDidHide', restore),
      Dimensions.addEventListener('change', ({ screen: next }: { screen: typeof screen }) => {
        // A transient bar can resize the window without rotating the screen.
        if (next.width !== screen.width || next.height !== screen.height) restore();
        screen = next;
      }),
    ];
    return () => {
      subscriptions.forEach(subscription => subscription.remove());
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, []);
  // Expo merges mounted entries. Only this permanent entry owns visibility.
  // Focused screens and dialogs can change icon contrast without flashing it.
  return Platform.OS === 'android' ? <NavigationBar hidden /> : null;
}

function IosTradeStatusBar({ style }: { style: IconStyle }) {
  const chrome = useSyncExternalStore(tradeChrome.subscribe, tradeChrome.getSnapshot, tradeChrome.getServerSnapshot);
  return <StatusBar style={style} hidden={chrome.active && chrome.enabled && chrome.hidden && !chrome.blocked} />;
}

function Bars({ style, navigationStyle = style, backgroundColor, immersive = false }: Props) {
  useEffect(() => {
    // Match exposed window pixels to the existing screen, without painting an
    // opaque system bar or changing the user's appearance preference.
    if (Platform.OS !== 'web') void SystemUI.setBackgroundColorAsync(backgroundColor).catch(() => undefined);
  }, [backgroundColor]);
  return <>
    {Platform.OS === 'ios' && immersive ? <IosTradeStatusBar style={style} /> : <StatusBar style={style} hidden={false} />}
    {Platform.OS === 'android' && <NavigationBar style={navigationStyle} />}
  </>;
}

/** Kept-alive tabs must release their bar entries when another route is focused. */
export function ScreenSystemBars(props: Props) {
  const focused = useIsFocused();
  const covered = useSyncExternalStore(startupCovers.subscribe, startupCovers.getSnapshot, noServerCover);
  return focused && !covered ? <Bars {...props} /> : null;
}

/** Outside the navigator: retain the dark welcome/retry cover's bar ownership. */
export function StartupSystemBars() {
  useEffect(() => startupCovers.acquire(), []);
  return <Bars style="light" backgroundColor="#0D1011" />;
}

/** The dimmed top needs light icons; a bottom sheet paints a light bottom surface. */
export function ModalSystemBars({ centered = false }: { centered?: boolean }) {
  return <>
    <StatusBar style="light" hidden={false} />
    {Platform.OS === 'android' && <NavigationBar style={centered ? 'light' : 'dark'} />}
  </>;
}
