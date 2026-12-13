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
  primary: '#C8F169', onPrimary: '#0D1011',
  darkBg: '#0D1011', darkSurface: '#161A1B', darkRaised: '#1D2224',
  darkText: '#F4F3EF', darkSub: '#A3AAA7', darkBorder: '#2A3032',
  darkUp: '#C8F169', darkDown: '#F08A82',
  sheet: '#F4F3EF', sheetText: '#0D1011', sheetSub: '#5C615F',
  sheetBorder: '#DDDFD8', sheetRaised: '#E8E9E2', sheetUp: '#117A4B', sheetDown: '#B83A33',
  tab: '#161A1B', activeTab: '#FFFFFF', onActiveTab: '#0D1011',
  overlay: '#00000099', transparent: 'transparent',
};
const light = {
  ...palette, bg: '#F4F6F1', card: '#FFFFFF', raised: '#EBEFE7',
  text: '#202622', sub: '#68736A', border: '#E1E6DE',
  primary: '#202622', onPrimary: '#FFFFFF',
  sheet: '#FFFFFF', sheetText: '#202622', sheetSub: '#68736A', sheetBorder: '#E1E6DE', sheetRaised: '#F0F3EC', sheetUp: '#138360', sheetDown: '#C44850',
  tab: '#191D1B', activeTab: '#F5F7F2', onActiveTab: '#191D1B',
  danger: '#C44850', up: '#138360', down: '#C44850',
};
const dark: typeof light = {
  ...palette, bg: palette.darkBg, card: palette.darkSurface, raised: palette.darkRaised,
  text: palette.darkText, sub: palette.darkSub, border: palette.darkBorder,
  danger: palette.darkDown, up: palette.darkUp, down: palette.darkDown,
};
export type Colors = typeof light;
const Ctx = createContext<{ colors: Colors; mode: Mode; setMode: (m: Mode) => void }>({ colors: dark, mode: 'dark', setMode: () => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>('dark');
  useEffect(() => { AsyncStorage.getItem('theme').then((v) => v && setModeState(v as Mode)); }, []);
  const setMode = (m: Mode) => { setModeState(m); AsyncStorage.setItem('theme', m); };
  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
  return <Ctx.Provider value={{ colors: isDark ? dark : light, mode, setMode }}>{children}</Ctx.Provider>;
}
/** A visual surface override; the user's saved appearance preference is untouched. */
export function ThemeSurface({ tone, children, systemBars = false }: { tone: 'light' | 'dark'; children: React.ReactNode; systemBars?: boolean }) {
  const theme = useContext(Ctx);
  return <Ctx.Provider value={{ ...theme, colors: tone === 'light' ? light : dark }}>{systemBars && <StartupSystemBars />}{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
