import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Asset, Candle, marketData, marketTimeframes } from '../lib/market';
import { AdvancedIndicators } from './AdvancedIndicators';
import { useTradeColors, useTheme } from '../lib/theme';
import { tradeRadii, tradeSpace } from '../lib/tradeTheme';
import { useReducedMotion } from '../lib/useReducedMotion';
import { ContentState } from './ContentState';
import { ChartReadout, InteractiveChartPlot } from './InteractiveChartPlot';
import { useChartController } from './useChartController';
import { useChartGestures, type ChartParentScroll } from './useChartGestures';
import { AppButton, Label, Row, Sheet } from './design';
import { SegmentedControl } from './SegmentedControl';

type ExternalChartData = {
  candles: Candle[]; timeframe: string; loading: boolean; error: string;
  onTimeframeChange?: (timeframe: string) => void; onRetry: () => void; sample: boolean;
  moving?: boolean; forming?: boolean; initialMode?: 'Line' | 'Candles'; replay?: boolean;
  clock?: { remaining: number; paused: boolean; toggle: () => void };
};
type ChartLevel = { label: string; price: number; color: string };
const namesAm: Record<string, string> = {
  'Resistance · 20 bars': 'ተቃውሞ · 20 ሻማዎች',
  'Support · 20 bars': 'ድጋፍ · 20 ሻማዎች',
  'Prior bar high': 'የቀድሞው ሻማ ከፍተኛ ዋጋ',
  'Pivot · prior bar': 'መሀል ነጥብ · የቀድሞው ሻማ',
  'Prior bar low': 'የቀድሞው ሻማ ዝቅተኛ ዋጋ',
};

function candleTime(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  if (total >= 3600) return Math.floor(total / 3600) + 'h ' + two(Math.floor(total / 60) % 60) + 'm';
  return two(Math.floor(total / 60)) + ':' + two(total % 60);
}

export function TradingChart({ asset, small = false, plotHeight, compactControls = false, referenceUI = false, terminal = false, accentColor, external, keyLevels = [], presentation = 'default', fullScreen = false, onFullScreenChange, fill = false, fillHeight, parentScroll, language }: {
  asset: Asset; small?: boolean; plotHeight?: number; compactControls?: boolean; referenceUI?: boolean; terminal?: boolean; accentColor?: string;
  external?: ExternalChartData;
  keyLevels?: ChartLevel[];
  presentation?: 'default' | 'trade';
  fullScreen?: boolean;
  onFullScreenChange?: (next: boolean) => void;
  /** Fit a reference chart to a definite-height parent without remounting it. */
  fill?: boolean;
  /** Parent's inner height is also available before a web resize observer fires. */
  fillHeight?: number;
  parentScroll?: ChartParentScroll;
  language?: string;
}) {
  const { colors } = useTheme();
  const tradePresentation = presentation === 'trade';
  const am = language === 'am';
  const chartTerminal = terminal && !tradePresentation;
  const tradeColors = useTradeColors();
  const tone = colors.bg !== colors.darkBg ? 'light' : 'dark';
  const lineColor = tradePresentation ? tradeColors.text : accentColor ?? (referenceUI ? '#456987' : colors.text);
  const priceColor = tradePresentation ? tradeColors.primary : chartTerminal ? accentColor ?? colors.primary : colors.primary;
  const gridColor = tradePresentation ? tradeColors.grid : chartTerminal ? '#29332D' : colors.border;
  const axisColor = tradePresentation ? tradeColors.sub : chartTerminal ? '#A0AAA2' : colors.sub;
  const controlColor = tradePresentation ? tradeColors.text : chartTerminal ? '#F4F6EF' : colors.text;
  const controlSurface = tradePresentation ? tradeColors.raised : chartTerminal ? '#202923' : colors.raised;
  const controlBorder = tradePresentation ? tradeColors.border : gridColor;
  const controlRadius = tradePresentation ? tradeRadii.control : 14;
  const scopedChartPaint = {
    line: lineColor, price: priceColor,
    onPrice: tradePresentation ? tradeColors.onPrimary : chartTerminal ? '#101811' : colors.onPrimary,
    grid: gridColor, axis: axisColor, text: tradePresentation ? tradeColors.text : colors.text,
    up: tradePresentation ? tradeColors.up : chartTerminal ? '#6EE7BE' : colors.up,
    down: tradePresentation ? tradeColors.down : chartTerminal ? '#FF8993' : colors.down,
  };
  const chartLevels = tradePresentation ? keyLevels.map(level => ({ ...level, color: level.label.startsWith('Support') ? tradeColors.up : tradeColors.sub })) : keyLevels;
  const [demoCandles, setCandles] = useState<Candle[]>([]);
  const [demoFrame, setDemoFrame] = useState('1h');
  const [demoIdentity, setDemoIdentity] = useState('');
  const [mode, setMode] = useState(external?.initialMode ?? (referenceUI && !external?.moving ? 'Line' : 'Candles'));
  const [demoError, setError] = useState('');
  const [demoLoading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [width, setWidth] = useState(320);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [framesOpen, setFramesOpen] = useState(false);
  const [average, setAverage] = useState(false);
  const [levelsVisible, setLevelsVisible] = useState(!tradePresentation);
  const [moveMode, setMoveMode] = useState(false);
  const [availableHeight, setAvailableHeight] = useState(0);
  const [toolbarHeight, setToolbarHeight] = useState(44);
  const controlGap = tradePresentation ? width < 330 ? 4 : tradeSpace.xs : chartTerminal ? 6 : 10;
  const candles = external ? external.candles : demoCandles;
  const frame = external?.timeframe ?? demoFrame;
  const chartIdentity = `${asset.symbol}:${frame}`;
  const error = external?.error ?? (demoIdentity === chartIdentity ? demoError : '');
  const loading = external?.loading ?? (demoLoading || demoIdentity !== chartIdentity);
  const chartAvailable = !loading && !error && candles.length > 0;
  const sample = external?.sample ?? true;
  const externalMode = !!external;
  const canChangeFrame = !external || !!external.onTimeframeChange;
  const setFrame = (next: string) => {
    if (external) external.onTimeframeChange?.(next);
    else { setLoading(true); setError(''); setDemoFrame(next); }
  };

  useEffect(() => {
    if (externalMode) return;
    let active = true;
    marketData.candles(asset, frame).then(data => {
      if (active) {
        setCandles(data);
        setDemoIdentity(chartIdentity);
        setError('');
        setLoading(false);
      }
    }).catch(() => {
      if (active) {
        setError('Chart unavailable. Try loading the simulated series again.');
        setDemoIdentity(chartIdentity);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [asset, chartIdentity, frame, retry, externalMode]);

  const fixedHeight = Math.max(180, plotHeight ?? (small ? 180 : 300));
  const toolbarSpace = referenceUI ? toolbarHeight + 8 : 0;
  const h = fill ? Math.max(80, (fillHeight || availableHeight || fixedHeight + toolbarSpace) - toolbarSpace) : fixedHeight;
  const axisWidth = Math.max(tradePresentation ? 80 : 72, asset.price.toFixed(asset.precision).length * 7 + 16);
  const plotW = Math.max(80, width - axisWidth);
  const controller = useChartController({ candles, forming: external ? external.forming ?? !!external.moving : true, identity: chartIdentity, initialCount: tradePresentation ? 28 : referenceUI ? 80 : 36 });
  // The embedded chart only takes vertical drags when the user asks to move it.
  const priceOffset = tradePresentation ? controller.priceOffset : undefined;
  const verticalPan = tradePresentation && (fill || moveMode);
  const clock = tradePresentation && chartAvailable ? external?.clock : undefined;
  const focused = useIsFocused();
  if (moveMode && (fill || !focused || !chartAvailable)) setMoveMode(false);
  const reducedMotion = useReducedMotion();
  const { gesture, cancelInteractions } = useChartGestures({
    parentScroll,
    viewport: controller.viewport, candles: controller.candles, crosshair: controller.crosshair,
    priceOffset: verticalPan ? priceOffset : undefined,
    interacting: controller.interacting, plotWidth: Math.max(1, plotW - 16), plotHeight: Math.max(1, h - 48), left: 8, top: 16,
    enabled: focused && chartAvailable && !controlsOpen && !framesOpen,
    reducedMotion: reducedMotion !== false,
  });
  useEffect(() => { cancelInteractions(); }, [asset.symbol, frame, cancelInteractions]);
  const act = (action: () => void) => { cancelInteractions(); action(); };
  const reload = () => { if (external) external.onRetry(); else { setLoading(true); setError(''); setRetry(value => value + 1); } };
  const zoomOut: ChartTool = { label: am ? 'ገበታውን አሳንስ' : 'Zoom out', icon: 'remove', disabled: !chartAvailable || !controller.controls.canZoomOut, onPress: () => act(controller.zoomOut) };
  const zoomIn: ChartTool = { label: am ? 'ገበታውን አጉላ' : 'Zoom in', icon: 'add', disabled: !chartAvailable || !controller.controls.canZoomIn, onPress: () => act(controller.zoomIn) };
  const reset: ChartTool = { label: am ? 'ገበታውን ወደ መጀመሪያው እይታ መልስ' : 'Reset chart view', icon: 'refresh', disabled: !chartAvailable, onPress: () => { setMoveMode(false); act(controller.reset); } };
  const zoomButtons = <Row style={{ gap: 0, backgroundColor: controlSurface, borderRadius: controlRadius }}>
    {[zoomOut, zoomIn, reset].map(tool =>
      <Pressable key={tool.label} accessibilityRole="button" accessibilityLabel={tool.label}
        accessibilityState={{ disabled: tool.disabled }} disabled={tool.disabled} onPress={tool.onPress}
        style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: tool.disabled ? 0.3 : pressed ? 0.6 : 1 })}>
        <Ionicons name={tool.icon} size={20} color={controlColor} />
      </Pressable>)}
  </Row>;
  const showToolbarZoom = tradePresentation && fill && chartAvailable && (fullScreen || width >= 448 || (fillHeight ?? availableHeight) >= 320);
  const tools: ChartTool[] = [
    { label: am ? 'የቀድሞ ሻማዎችን አሳይ' : 'Pan to earlier candles', icon: 'chevron-back', disabled: !chartAvailable || !controller.controls.canEarlier, onPress: () => act(controller.panEarlier) },
    zoomOut, zoomIn,
    { label: am ? 'ቀጣዮቹን ሻማዎች አሳይ' : 'Pan to later candles', icon: 'chevron-forward', disabled: !chartAvailable || !controller.controls.canLater, onPress: () => act(controller.panLater) },
    reset,
  ];
  const modeLabel = am ? mode === 'Line' ? 'የሻማ ገበታ አሳይ' : 'የመስመር ገበታ አሳይ' : `Switch to ${mode === 'Line' ? 'candlestick' : 'line'} chart`;
  const readout = chartAvailable && !small && (!referenceUI || external) ? <ChartReadout prepared={controller.prepared} viewport={controller.viewport} crosshair={controller.crosshair} plotW={plotW} precision={asset.precision} frame={frame} axisColor={axisColor} up={tradePresentation ? tradeColors.up : colors.up} down={tradePresentation ? tradeColors.down : colors.down} muted={tradePresentation ? tradeColors.sub : colors.sub} inspectionOnly={tradePresentation} am={am} /> : null;

  return <View onLayout={fill && !fillHeight ? event => setAvailableHeight(event.nativeEvent.layout.height) : undefined} style={{ gap: 8, flex: fill ? 1 : undefined, minHeight: fill ? 0 : undefined }}>
    {referenceUI && <View onLayout={fill ? event => setToolbarHeight(event.nativeEvent.layout.height) : undefined}>
      {tradePresentation && fullScreen && <Row style={{ flexWrap: 'wrap', paddingHorizontal: 4, paddingBottom: 4 }}>
        <Label bold size={14} color={controlColor}>{asset.symbol} · {am ? 'ልምምድ' : 'Simulated'}</Label>
        <Label bold size={14} color={controlColor} style={{ fontVariant: ['tabular-nums'] }}>{asset.price.toFixed(asset.precision)}</Label>
      </Row>}
      <Row style={{ justifyContent: chartTerminal || clock ? 'space-between' : 'flex-end', gap: controlGap, flexWrap: 'wrap' }}>
      {chartTerminal && <Label bold size={9} color="#A0AAA2" style={{ letterSpacing: 1.3 }}>PRICE ACTION</Label>}
      {clock && (controller.controls.canLater
        ? <Pressable accessibilityRole="button" accessibilityLabel={am ? 'ወደ ወቅታዊው የልምምድ ዋጋ ተመለስ' : 'Return to latest simulated price'} onPress={() => act(controller.latest)}
            style={{ flexDirection: 'row', gap: 3, alignItems: 'center', minHeight: 48, minWidth: 48 }}>
            <Ionicons name="play-forward" size={16} color={tradeColors.up} />
            <Label bold color={tradeColors.up} size={12}>{am ? 'ወቅታዊ' : 'Latest'}</Label>
          </Pressable>
        : <Pressable accessibilityRole="button" accessibilityLabel={am ? (clock.paused ? 'የልምምድ ገበያውን አስቀጥል' : 'የልምምድ ገበያውን አቁም') : (clock.paused ? 'Resume simulated market' : 'Pause simulated market')}
            accessibilityHint={am ? 'የውድድሩን ጨምሮ በሁሉም የልምምድ ዋጋዎች ላይ ይሠራል።' : 'Affects all simulated prices, including the virtual challenge.'}
            accessibilityValue={{ text: clock.paused ? (am ? 'ቆሟል' : 'Paused') : candleTime(clock.remaining) + (am ? ' ሻማው እስኪዘጋ' : ' until this candle closes') }}
            onPress={clock.toggle} style={{ minHeight: 48, minWidth: 48, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name={clock.paused ? 'play-circle' : 'pause-circle'} size={19} color={tradeColors.up} />
            <Label bold size={12} color={tradeColors.up} style={{ fontVariant: ['tabular-nums'] }}>{clock.paused ? (am ? 'ቀጥል' : 'Resume') : candleTime(clock.remaining)}</Label>
          </Pressable>)}
      {showToolbarZoom && zoomButtons}
      <Row style={{ gap: controlGap, flexWrap: onFullScreenChange ? 'wrap' : undefined, flexShrink: onFullScreenChange ? 1 : undefined, justifyContent: 'flex-end' }}>
        {canChangeFrame && <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የገበታውን የጊዜ ክፍተት ቀይር' : 'Change chart timeframe'} onPress={() => act(() => setFramesOpen(true))} style={({ pressed }) => ({ minHeight: tradePresentation ? 48 : 44, minWidth: 48, justifyContent: 'center', paddingHorizontal: tradePresentation ? width < 330 ? 6 : 12 : chartTerminal ? 11 : 14, borderRadius: controlRadius, borderWidth: chartTerminal || tradePresentation ? 1 : 0, borderColor: controlBorder, backgroundColor: controlSurface, flexDirection: 'row', gap: controlGap, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}><Label bold size={12} color={controlColor}>{frame}</Label><Ionicons name="chevron-down" size={12} color={controlColor} /></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={modeLabel} onPress={() => act(() => setMode(value => value === 'Line' ? 'Candles' : 'Line'))} style={({ pressed }) => ({ minHeight: tradePresentation ? 48 : 44, width: tradePresentation ? 48 : 44, borderRadius: controlRadius, borderWidth: chartTerminal || tradePresentation ? 1 : 0, borderColor: controlBorder, backgroundColor: controlSurface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name={mode === 'Line' ? 'stats-chart-outline' : 'pulse-outline'} size={21} color={controlColor} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? 'የገበታ መለኪያዎችና መቆጣጠሪያዎች' : 'Chart indicators and controls'} onPress={() => act(() => setControlsOpen(true))} style={({ pressed }) => ({ minHeight: tradePresentation ? 48 : 44, width: tradePresentation ? 48 : 44, borderRadius: controlRadius, borderWidth: chartTerminal || tradePresentation ? 1 : 0, borderColor: controlBorder, backgroundColor: controlSurface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name="color-wand-outline" size={21} color={tradePresentation ? average ? tradeColors.up : controlColor : average ? chartTerminal ? lineColor : colors.primary : controlColor} /></Pressable>
        {!tradePresentation && <Pressable accessibilityRole="button" accessibilityLabel="Reset chart view" disabled={!chartAvailable} accessibilityState={{ disabled: !chartAvailable }} onPress={() => act(controller.reset)} style={({ pressed }) => ({ minHeight: 44, width: 44, borderRadius: 14, borderWidth: chartTerminal ? 1 : 0, borderColor: gridColor, backgroundColor: controlSurface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name="refresh" size={19} color={controlColor} /></Pressable>}
        {onFullScreenChange && <Pressable accessibilityRole="button" accessibilityLabel={am ? (fullScreen ? 'ከሙሉ ማያ ገጽ ውጣ' : 'ገበታውን በሙሉ ማያ ገጽ ክፈት') : (fullScreen ? 'Exit full-screen chart' : 'Open full-screen chart')} accessibilityState={{ expanded: fullScreen }} onPress={() => { cancelInteractions(true); onFullScreenChange(!fullScreen); }} style={({ pressed }) => ({ minHeight: 44, width: 44, borderRadius: controlRadius, borderWidth: chartTerminal || tradePresentation ? 1 : 0, borderColor: controlBorder, backgroundColor: controlSurface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name={fullScreen ? 'contract-outline' : 'expand-outline'} size={20} color={controlColor} /></Pressable>}
      </Row>
    </Row></View>}
    {!tradePresentation && readout}
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height: h }}
      accessibilityLabel={am ? `${asset.symbol} የልምምድ ገበታ። በሁለት ጣቶች ያሳንሱ ወይም ያጉሉ፣ ለማንቀሳቀስ ይጎትቱ፣ ለማጉላት ሁለት ጊዜ ይንኩ፣ ለመመርመር ተጭነው ይያዙ።` : `${asset.symbol} ${clock?.paused ? 'paused simulated' : external?.moving ? 'moving simulated' : sample ? 'simulated sample' : 'supplied'} ${mode.toLowerCase()} chart. Pinch to zoom, drag ${verticalPan ? 'in any direction' : 'sideways'} to pan, double tap to zoom, and hold to inspect. Chart tools include zoom, pan and reset buttons.`}>
      {loading ? <View style={{ flex: 1, justifyContent: 'center' }}><ContentState kind="skeleton" tone={tone} title="Loading chart" /></View>
        : error ? <View style={{ flex: 1, justifyContent: 'center' }}><ContentState kind="error" tone={tone} title="Chart unavailable" detail={error} onRetry={reload} /></View>
          : !candles.length ? <View style={{ flex: 1, justifyContent: 'center' }}><ContentState kind="empty" tone={tone} title="No chart data" detail={sample ? 'There are no sample candles for this asset and timeframe.' : 'Candles will appear when the market feed is connected.'} /></View>
            : <InteractiveChartPlot latestPrice={tradePresentation && external?.moving ? asset.price : undefined} prepared={controller.prepared} viewport={controller.viewport} crosshair={controller.crosshair} gesture={gesture}
              width={width} height={h} plotW={plotW} precision={asset.precision} frame={frame} mode={small ? 'Line' : mode} average={average} terminal={chartTerminal} area={referenceUI} levels={chartLevels} axisFontSize={tradePresentation ? 11 : 9} averageColor={tradePresentation ? tradeColors.average : undefined}
              tradeStyle={tradePresentation} replay={external?.replay} priceOffset={priceOffset} verticalPan={verticalPan} showLevels={levelsVisible} paint={scopedChartPaint} />}
      {tradePresentation && fill && chartAvailable && !controller.controls.canZoomOut &&
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 0, alignSelf: 'center', backgroundColor: tradeColors.surface, borderRadius: 8, paddingHorizontal: 8 }}>
          <Label muted size={11}>{am ? 'ሁሉም ሻማዎች ይታያሉ' : `Showing all ${candles.length} bars`}</Label>
        </View>}
      {tradePresentation && chartAvailable && readout}
    </View>
    {tradePresentation && referenceUI && !fill && chartAvailable && <>
      <Row style={{ flexWrap: 'wrap', gap: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? moveMode ? 'ማንቀሳቀስ ጨርስ' : 'ገበታውን አንቀሳቅስ' : moveMode ? 'Finish moving chart' : 'Move chart'}
          accessibilityState={{ selected: moveMode }}
          accessibilityHint={am
            ? moveMode ? 'ገጹን እንደገና ለማሸብለል ይጫኑ።' : 'ገበታውን በፈለጉት አቅጣጫ ይጎትቱ። ገጹን ለማሸብለል ጨርስ ይጫኑ።'
            : moveMode ? 'Restore page scrolling over the chart.' : 'Drag the chart in any direction. Select Done to scroll the page again.'}
          onPress={() => act(() => setMoveMode(value => !value))}
          style={({ pressed }) => ({ minHeight: 48, minWidth: 48, paddingHorizontal: 10, gap: 6, flexDirection: 'row', alignItems: 'center', borderRadius: controlRadius, backgroundColor: moveMode ? tradeColors.primary : controlSurface, opacity: pressed ? 0.65 : 1 })}>
          <Ionicons name={moveMode ? 'checkmark' : 'move-outline'} size={18} color={controlColor} />
          <Label bold size={12} color={controlColor}>{am ? moveMode ? 'ጨርስ' : 'አንቀሳቅስ' : moveMode ? 'Done' : 'Move'}</Label>
        </Pressable>
        {zoomButtons}
      </Row>
      {!controller.controls.canZoomOut && <Label size={12} muted>{am ? 'የዋጋ ታሪኩ በሙሉ እየታየ ነው።' : `Showing all ${candles.length} bars for this timeframe.`}</Label>}
    </>}
    {referenceUI && <>
      <Sheet visible={framesOpen} title={am ? 'የገበታው የጊዜ ክፍተት' : 'Chart timeframe'} closeLabel={am ? 'ዝጋ' : undefined} onClose={() => setFramesOpen(false)}>{marketTimeframes.map(value => <AppButton key={value} label={value} variant={frame === value ? 'primary' : 'secondary'} onPress={() => { if (value !== frame) setFrame(value); setFramesOpen(false); }} />)}</Sheet>
      <Sheet visible={controlsOpen} title={am ? 'የገበታ መሣሪያዎች' : 'Chart tools'} closeLabel={am ? 'ዝጋ' : undefined} onClose={() => setControlsOpen(false)}>
        {tradePresentation && <>
          {controlsOpen && <AdvancedIndicators candles={candles} precision={asset.precision} am={am} frame={frame} />}
          <Label muted size={13}>{am ? 'ሰዓቱ ይህ ሻማ እስኪዘጋ የቀረውን ጊዜ ያሳያል። ሲያቆሙት ሁሉም የልምምድ ገበያዎች ይቆማሉ።' : 'The timer shows how long until this simulated candle closes. Pausing freezes all practice markets.'}</Label>
          <Label muted size={13}>{am ? 'በሁለት ጣቶች ገበታውን ያጉሉ ወይም ያሳንሱ። የቀድሞ ዋጋዎችን ለማየት ወደ ጎን ይጎትቱ። ወደ ላይና ታች ለመጎተት አንቀሳቅስ ይጫኑ።' : 'Pinch to zoom or drag sideways for older prices. Use Move or full screen to drag vertically. Latest keeps your zoom. Reset restores the original view.'}</Label>
          {!!keyLevels.length && <AppButton label={am ? (levelsVisible ? 'የማጣቀሻ ደረጃዎችን ደብቅ' : 'የማጣቀሻ ደረጃዎችን አሳይ') : (levelsVisible ? 'Hide reference levels' : 'Show reference levels')} variant="secondary" onPress={() => setLevelsVisible(value => !value)} />}
        </>}
        <AppButton label={am ? (average ? 'የ7 ሻማዎችን አማካይ ደብቅ' : 'የ7 ሻማዎችን አማካይ አሳይ') : (average ? 'Hide 7-period moving average' : 'Show 7-period moving average')} variant="secondary" onPress={() => act(() => setAverage(value => !value))} />{!tradePresentation && <Label muted size={12}>The moving average smooths the last seven completed {sample ? 'simulated ' : ''}closing prices.</Label>}{keyLevels.length > 0 && <><Label bold>{am ? 'የማጣቀሻ ደረጃዎች' : 'Reference levels'} · {frame}</Label>{keyLevels.map(level => <Row key={level.label} style={{ flexWrap: 'wrap' }}><Label size={12}>{am ? namesAm[level.label] ?? level.label : level.label}</Label><Label bold size={12}>{level.price.toFixed(asset.precision)}</Label></Row>)}{!tradePresentation && <Label muted size={11}>Support and resistance use the previous 20 completed bars. The pivot uses the previous bar. Levels exclude the forming candle and are practice references.</Label>}</>}<ChartTools am={am} modeLabel={modeLabel} mode={mode} onModeChange={() => act(() => setMode(mode === 'Candles' ? 'Line' : 'Candles'))} tools={tools} width={width} />{!tradePresentation && <HistoricalCaption candles={candles} sample={sample} moving={external?.moving} />}</Sheet>
    </>}
    {!small && !referenceUI && <>
      <Row style={{ gap: 8 }}>
        {canChangeFrame ? <View style={{ flex: 1 }}><SegmentedControl options={[...marketTimeframes]} value={frame} tone={tone} onChange={value => { if (value !== frame) setFrame(value); }} /></View> : <Label muted size={12}>Study timeframe · {frame}</Label>}
        {compactControls && <Pressable accessibilityRole="button" accessibilityLabel="Chart controls" onPress={() => act(() => setControlsOpen(true))} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, opacity: pressed ? 0.6 : 1 })}><Ionicons name="options-outline" size={20} color={colors.text} /></Pressable>}
      </Row>
      {compactControls ? <Sheet visible={controlsOpen} title="Chart controls" onClose={() => setControlsOpen(false)}><ChartTools am={am} modeLabel={modeLabel} mode={mode} onModeChange={() => act(() => setMode(mode === 'Candles' ? 'Line' : 'Candles'))} tools={tools} width={width} />{!tradePresentation && <HistoricalCaption candles={candles} sample={sample} moving={external?.moving} />}</Sheet> : <><ChartTools am={am} modeLabel={modeLabel} mode={mode} onModeChange={() => act(() => setMode(mode === 'Candles' ? 'Line' : 'Candles'))} tools={tools} width={width} />{!tradePresentation && <HistoricalCaption candles={candles} sample={sample} moving={external?.moving} />}</>}
    </>}
  </View>;
}


type ChartTool = { label: string; icon: keyof typeof Ionicons.glyphMap; disabled: boolean; onPress: () => void };
function ChartTools({ am, modeLabel, mode, onModeChange, tools, width }: { am: boolean; modeLabel: string; mode: string; onModeChange: () => void; tools: ChartTool[]; width: number }) {
  const { colors } = useTheme();
  return <Row style={{ flexWrap: 'wrap', gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={modeLabel} onPress={onModeChange} style={({ pressed }) => ({ minHeight: 48, minWidth: 48, paddingHorizontal: 8, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name={mode === 'Candles' ? 'stats-chart-outline' : 'pulse-outline'} color={colors.sub} size={16} />{width >= 270 && <Label size={12} muted>{am ? (mode === 'Line' ? 'መስመር' : 'ሻማ') : mode}</Label>}</Pressable>
    <Row style={{ gap: 0, flexWrap: 'wrap' }}>{tools.map(tool => <Pressable key={tool.label} accessibilityRole="button" accessibilityLabel={tool.label} accessibilityState={{ disabled: tool.disabled }} disabled={tool.disabled} onPress={tool.onPress} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: tool.disabled ? 0.3 : pressed ? 0.6 : 1 })}><Ionicons name={tool.icon} size={17} color={colors.text} /></Pressable>)}</Row>
  </Row>;
}
function HistoricalCaption({ candles, sample = true, moving = false }: { candles?: Candle[]; sample?: boolean; moving?: boolean }) {
  const last = candles?.[candles.length - 1];
  return <Row style={{ flexWrap: 'wrap' }}><Label muted size={9}>{moving ? 'Simulated history + forming bar · no live feed' : sample ? 'Simulated sample candles' : 'Supplied candle series'}</Label><Label muted size={9}>{last ? new Date(last.time).toISOString().slice(0, 10) : 'No candle date'} · UTC</Label></Row>;
}
