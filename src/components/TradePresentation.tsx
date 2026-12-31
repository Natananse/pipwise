import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Asset, Candle } from '../lib/market';
import { fonts, useTheme, useTradeColors } from '../lib/theme';
import { tradeRadii as r, tradeSpace as s, tradeType as t } from '../lib/tradeTheme';
import { useReducedMotion } from '../lib/useReducedMotion';
import { ScreenSystemBars } from './ScreenSystemBars';

export function TradeSurface({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useTradeColors();
  const { colors } = useTheme();
  return <View style={[{ flex: 1, backgroundColor: c.bg }, style]}>
    <ScreenSystemBars style={colors.bg === colors.darkBg ? 'light' : 'dark'} backgroundColor={c.bg} immersive />
    {children}
  </View>;
}

export function TradeTopBar({ am, equity, onInfo, onPortfolio, topInset }: { am?: boolean; equity: string; onInfo: () => void; onPortfolio: () => void; topInset: number }) {
  const c = useTradeColors();
  return <View style={[styles.topBar, { paddingTop: topInset + 4 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ፖርትፎሊዮ ይክፈቱ' : 'Open portfolio'} accessibilityValue={{ text: equity }} onPress={onPortfolio} style={{ flex: 1, minHeight: 48, gap: 6, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
      <Text style={[styles.caption, { color: c.sub }, am && { fontFamily: fonts.ethiopic }]}>{am ? 'የልምምድ ሂሳብ ዋጋ' : 'Virtual equity'}  ›</Text>
      <Text accessibilityLabel={am ? `የልምምድ ሂሳብ ዋጋ ${equity}` : `Virtual equity ${equity}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[styles.equity, { color: c.text }]}>{equity}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ስለ ልምምዱ' : 'About this practice'} onPress={onInfo} style={({ pressed }) => [styles.infoButton, { backgroundColor: c.raised, opacity: pressed ? 0.6 : 1 }]}><Ionicons name="information" size={22} color={c.text} /></Pressable>
  </View>;
}

/** Surface only: the route owns selection and its accessible Pressable. */
export function TradeAssetTile({ children, selected }: { children: React.ReactNode; selected: boolean }) {
  const c = useTradeColors();
  return <View style={[styles.assetTile, { backgroundColor: selected ? c.selection : c.surface, borderColor: selected ? c.accent : c.border, borderWidth: selected ? 2 : 1 }]}>{children}</View>;
}

/** These points are the simulator's recent closes, not decorative invented data. */
export function TradeSparkline({ candles, positive }: { candles: readonly Candle[]; positive: boolean }) {
  const c = useTradeColors();
  const path = useMemo(() => {
    const closes = candles.slice(-18).map(candle => candle.close);
    if (!closes.length) return '';
    const low = Math.min(...closes), high = Math.max(...closes);
    const span = Math.max(high - low, Math.abs(high) * 0.00001, Number.EPSILON);
    return closes.map((value, index) => `${index ? 'L' : 'M'}${2 + index / Math.max(1, closes.length - 1) * 44},${18 - (value - low) / span * 14}`).join(' ');
  }, [candles]);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden><Svg width={48} height={22} viewBox="0 0 48 22"><Path d={path} stroke={positive ? c.up : c.down} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg></View>;
}

export function TradeHeroQuote({ am, asset, quote, paused, compact = false }: { am?: boolean; asset: Asset; quote: string; paused: boolean; compact?: boolean }) {
  const c = useTradeColors();
  const reducedMotion = useReducedMotion();
  const previous = useRef({ symbol: asset.symbol, price: asset.price });
  const [up] = useState(() => new Animated.Value(0));
  const [down] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const before = previous.current;
    previous.current = { symbol: asset.symbol, price: asset.price };
    const delta = before.symbol === asset.symbol ? Math.sign(asset.price - before.price) : 0;
    // Keep direction flashes on the native driver. A quote tick already renders
    // the new price and must not queue another React update from this effect.
    up.setValue(0);
    down.setValue(0);
    if (reducedMotion !== false || !delta || paused) return;
    const glow = delta < 0 ? down : up;
    glow.setValue(1);
    const animation = Animated.timing(glow, { toValue: 0, duration: 280, useNativeDriver: Platform.OS !== 'web', isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [asset.price, asset.symbol, up, down, paused, reducedMotion]);
  const positive = asset.change >= 0;
  return <View style={[styles.hero, compact && styles.compactHero]}>
    <View style={{ flexDirection: 'row', gap: s.xs, alignItems: 'center' }}>
      <Text accessibilityLabel={am ? `የልምምድ ዋጋ ${quote}` : `Current simulated price ${quote}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.heroPrice, { color: c.text }, compact && { fontSize: 22, lineHeight: 28, letterSpacing: -0.4 }]}>{quote}</Text>
      <View pointerEvents="none" aria-hidden style={{ width: 22, height: 22 }}>
        <Animated.View style={{ opacity: up }}><Ionicons name="arrow-up" size={22} color={c.up} /></Animated.View>
        <Animated.View style={{ position: 'absolute', opacity: down }}><Ionicons name="arrow-down" size={22} color={c.down} /></Animated.View>
      </View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: s.xs, flexWrap: 'wrap' }}>
      <Text style={[styles.change, { color: positive ? c.up : c.down }]}>{positive ? '↗ +' : '↘ '}{asset.change.toFixed(2)}%</Text>
      {paused && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.sub }, am && { fontFamily: fonts.ethiopic }]}>{am ? 'ቆሟል' : 'Paused'}</Text>}
    </View>
  </View>;
}

export function TradeChartCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useTradeColors();
  return <View style={[styles.chartCard, { borderColor: c.border, backgroundColor: c.surface }, style]}>{children}</View>;
}

export function TradeFooter({ children, bottomSpace, leftInset, rightInset }: { children: React.ReactNode; bottomSpace: number; leftInset: number; rightInset: number }) {
  const c = useTradeColors();
  return <View style={[styles.footer, { backgroundColor: c.bg, paddingBottom: bottomSpace + s.xs, left: leftInset, right: rightInset }]}><View style={styles.actions}>{children}</View></View>;
}

export function TradeActionButton({ am, disabled, direction, selected, onPress }: { am?: boolean; disabled?: boolean; selected: boolean; direction: 'buy' | 'sell'; onPress: () => void }) {
  const c = useTradeColors();
  const reducedMotion = useReducedMotion();
  const buy = direction === 'buy';
  const label = am ? (buy ? 'ይግዙ' : 'ይሽጡ') : buy ? 'Buy' : 'Sell';
  const color = buy ? c.up : c.down;
  return <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={am ? 'የልምምድ ትዕዛዝ ይከፍታል' : 'Opens a virtual order ticket'}
    accessibilityState={{ selected, disabled }} onPress={onPress}
    style={({ pressed }) => [styles.action, { backgroundColor: c.surface, borderColor: color, borderWidth: selected ? 2 : 1,
      opacity: disabled ? 0.5 : pressed ? 0.75 : 1, transform: [{ scale: pressed && reducedMotion === false ? 0.98 : 1 }] }]}>
    <Text style={[styles.actionText, { color }, am && { fontFamily: fonts.ethiopic }]}>{buy ? '↗ ' : '↘ '}{label}</Text>
  </Pressable>;
}

export function TradeSkeleton() {
  const c = useTradeColors();
  return <View accessibilityLabel="Preparing your practice workspace" accessibilityState={{ busy: true }} style={{ padding: s.md, gap: s.md }}>
    <View style={{ flexDirection: 'row', gap: s.xs }}>{[0, 1].map(index => <View key={index} style={{ width: 144, height: 76, borderRadius: r.control, backgroundColor: c.raised }} />)}</View>
    <View style={{ height: 64, width: '75%', borderRadius: r.control, backgroundColor: c.raised }} />
    <View style={{ height: 280, borderRadius: r.card, backgroundColor: c.raised }} />
  </View>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: s.sm, paddingHorizontal: s.sm, paddingBottom: 0, width: '100%', maxWidth: 1160, alignSelf: 'center' },
  caption: { fontFamily: fonts.medium, fontSize: t.caption, lineHeight: 17 },
  equity: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 18, fontVariant: ['tabular-nums'] },
  infoButton: { width: 48, height: 48, borderRadius: r.pill, alignItems: 'center', justifyContent: 'center' },
  assetTile: { width: 152, borderRadius: r.control, overflow: 'hidden' },
  hero: { paddingHorizontal: s.md, paddingBottom: 12, gap: 2 },
  compactHero: { paddingHorizontal: 0, paddingBottom: 0, maxWidth: '100%', flexShrink: 1, alignItems: 'flex-end' },
  heroPrice: { flexShrink: 1, fontFamily: fonts.extraBold, fontSize: 42, lineHeight: 52, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  change: { fontFamily: fonts.semibold, fontSize: t.body, lineHeight: 22 },
  chartCard: { marginHorizontal: s.xs, padding: 10, borderWidth: 1, borderRadius: r.card },
  footer: { position: 'absolute', bottom: 0, paddingHorizontal: s.md, paddingTop: s.xs },
  actions: { flexDirection: 'row', gap: s.xs, width: '100%', maxWidth: 1120, alignSelf: 'center' },
  action: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: r.control, paddingHorizontal: s.xs, paddingVertical: s.xs },
  actionText: { fontFamily: fonts.bold, fontSize: 17, textAlign: 'center' },
});
