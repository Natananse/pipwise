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
function palette(c: typeof tradeColors) {
  return {
    primary: c.primary, onPrimary: c.onPrimary, bg: c.bg, card: c.surface, raised: c.raised,
    text: c.text, sub: c.sub, border: c.border, selection: c.selection, onSelection: c.onSelection,
    danger: c.down, up: c.up, down: c.down,
    darkBg: darkTradeColors.bg, darkSurface: darkTradeColors.surface, darkRaised: darkTradeColors.raised,
    darkText: darkTradeColors.text, darkSub: darkTradeColors.sub, darkBorder: darkTradeColors.border,
    darkUp: darkTradeColors.up, darkDown: darkTradeColors.down,
    sheet: c.surface, sheetText: c.text, sheetSub: c.sub, sheetBorder: c.border,
    sheetRaised: c.raised, sheetUp: c.up, sheetDown: c.down,
    tab: '#102039', activeTab: '#EAF1FF', onActiveTab: '#163E98',
    overlay: '#030C1D99', transparent: 'transparent',
  };
}
const light = palette(tradeColors);
const dark = palette(darkTradeColors);
export type Colors = typeof light;
const Ctx = createContext<{ colors: Colors; mode: Mode; setMode: (m: Mode) => void }>({ colors: dark, mode: 'dark', setMode: () => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>('system');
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
