import { tradeColors, darkTradeColors } from './tradeTheme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { StartupSystemBars } from '../components/ScreenSystemBars';

export type Mode = 'system' | 'light' | 'dark';
export const fonts = {
  ethiopic: 'NotoSansEthiopic_500Medium',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
};
const palette = {
  primary: '#72E8B5', onPrimary: '#0D1011',
  darkBg: '#0D1011', darkSurface: '#161A1B', darkRaised: '#1D2224',
  darkText: '#F4F3EF', darkSub: '#A3AAA7', darkBorder: '#2A3032',
  darkUp: '#72E8B5', darkDown: '#F08A82',
  sheet: '#F4F3EF', sheetText: '#0D1011', sheetSub: '#5C615F',
  sheetBorder: '#DDDFD8', sheetRaised: '#E8E9E2', sheetUp: '#117A4B', sheetDown: '#B83A33',
  tab: '#042E25', activeTab: '#D9F6E9', onActiveTab: '#063C2E',
  overlay: '#00000099', transparent: 'transparent',
};
const light = {
  ...palette, selection: '#E2F5EB', onSelection: '#202622', bg: '#F4F8F5', card: '#FFFFFF', raised: '#EAF2ED',
  text: '#202622', sub: '#62695F', border: '#DDE8E1',
  primary: '#006B50', onPrimary: '#FFFFFF',
  sheet: '#FFFFFF', sheetText: '#202622', sheetSub: '#62695F', sheetBorder: '#DDE8E1', sheetRaised: '#F0F3EC', sheetUp: '#18754D', sheetDown: '#B33F48',
  tab: '#042E25', activeTab: '#D9F6E9', onActiveTab: '#063C2E',
  danger: '#B33F48', up: '#18754D', down: '#B33F48',
};
const dark: typeof light = {
  ...palette, selection: '#1C3026', onSelection: palette.darkText, bg: palette.darkBg, card: palette.darkSurface, raised: palette.darkRaised,
  text: palette.darkText, sub: palette.darkSub, border: palette.darkBorder,
  danger: palette.darkDown, up: palette.darkUp, down: palette.darkDown,
};
export type Colors = typeof light;
const Ctx = createContext<{ colors: Colors; mode: Mode; setMode: (m: Mode) => void }>({ colors: dark, mode: 'dark', setMode: () => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  // New installations open on the original light surfaces. Saved choices,
  // including following the device, take precedence as soon as storage loads.
  const [mode, setModeState] = useState<Mode>('light');
  useEffect(() => { AsyncStorage.getItem('theme').then((v) => { if (v === 'system' || v === 'light' || v === 'dark') setModeState(v); }).catch(() => undefined); }, []);
  const setMode = (m: Mode) => { setModeState(m); void AsyncStorage.setItem('theme', m).catch(() => undefined); };
  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
  return <Ctx.Provider value={{ colors: isDark ? dark : light, mode, setMode }}>{children}</Ctx.Provider>;
}
/** A visual surface override; the user's saved appearance preference is untouched. */
export function ThemeSurface({ tone, children, systemBars = false }: { tone: 'light' | 'dark'; children: React.ReactNode; systemBars?: boolean }) {
  const theme = useContext(Ctx);
  return <Ctx.Provider value={{ ...theme, colors: tone === 'light' ? light : dark }}>{systemBars && <StartupSystemBars />}{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
export const useTradeColors = () => useTheme().colors === dark ? darkTradeColors : tradeColors;
