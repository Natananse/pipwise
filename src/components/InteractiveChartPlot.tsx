import React, { memo, useEffect, useId, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, ReduceMotion, useAnimatedProps, useAnimatedReaction, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { buildChartGeometry, clampViewport, visibleCandleIndex, type ChartViewport, type PreparedChartData } from '../lib/chartViewport';
import { fonts } from '../lib/theme';
import { Label } from './design';
import type { useChartGestures } from './useChartGestures';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
type Crosshair = { active: boolean; x: number; y: number };
type Geometry = ReturnType<typeof buildChartGeometry>;
type Values = {
  prepared: SharedValue<PreparedChartData>;
  viewport: SharedValue<ChartViewport>;
  crosshair: SharedValue<Crosshair>;
};
type Paint = { line: string; price: string; onPrice: string; grid: string; axis: string; up: string; down: string; text: string };
type Layout = { width: number; height: number; plotW: number; precision: number; latestPrice?: number };
export type ChartPlotLevel = { label: string; price: number; color: string };

/** A bounded number of SVG nodes; gesture updates only their native animated props. */
export const InteractiveChartPlot = memo(function InteractiveChartPlot({ prepared, viewport, crosshair, gesture, width, height, plotW, precision, latestPrice, frame, mode, average, terminal, area, paint, levels, tradeStyle = false, replay = false, priceOffset, verticalPan = false, showLevels = true, axisFontSize = 9, averageColor = '#EFAD43' }: Values & Layout & {
  gesture: ReturnType<typeof useChartGestures>['gesture'];
  tradeStyle?: boolean; replay?: boolean; priceOffset?: SharedValue<number>; verticalPan?: boolean; showLevels?: boolean;
  frame: string; mode: string; average: boolean; terminal: boolean; area: boolean; paint: Paint; levels: ChartPlotLevel[]; axisFontSize?: number; averageColor?: string;
}) {
  const id = useId().replace(/:/g, '');
  const top = 16;
  const bottom = height - 32;
  const geometry = useDerivedValue(() => buildChartGeometry(
    prepared.value, viewport.value,
    { left: 8, top, width: Math.max(1, plotW - 16), height: bottom - top, precision, replay },
    average, Math.max(16, Math.min(180, Math.floor(plotW / 1.5))), priceOffset?.value ?? 0,
    mode === 'Line' ? 'Line' : 'Candles',
  ));
  const visibleLevels = showLevels ? levels : [];
  const lineProps = useAnimatedProps(() => ({ d: geometry.value.linePath }));
  const areaProps = useAnimatedProps(() => ({ d: geometry.value.areaPath }));
  const averageProps = useAnimatedProps(() => ({ d: geometry.value.averagePath }));
  const upProps = useAnimatedProps(() => ({ d: geometry.value.upBodyPath, strokeWidth: Math.min(0.8, geometry.value.spacing * 0.15) }));
  const downProps = useAnimatedProps(() => ({ d: geometry.value.downBodyPath, strokeWidth: Math.min(0.8, geometry.value.spacing * 0.15) }));
  const upWickProps = useAnimatedProps(() => ({ d: geometry.value.upWickPath, strokeWidth: Math.min(1, geometry.value.spacing * 0.3) }));
  const downWickProps = useAnimatedProps(() => ({ d: geometry.value.downWickPath, strokeWidth: Math.min(1, geometry.value.spacing * 0.3) }));
  const priceLineProps = useAnimatedProps(() => ({ y1: geometry.value.lastY, y2: geometry.value.lastY, opacity: geometry.value.renderedBars ? 0.6 : 0 }));
  const crossXProps = useAnimatedProps(() => {
    const view = clampViewport(viewport.value, prepared.value.candles.length);
    const index = visibleCandleIndex(view, (crosshair.value.x - 8) / Math.max(1, plotW - 16));
    const ratio = view.count > 1 ? (index - view.start) / (view.count - 1) : 0.5;
    const x = 8 + ratio * (plotW - 16);
    return { x1: x, x2: x, opacity: crosshair.value.active ? 1 : 0 };
  });
  const crossYProps = useAnimatedProps(() => {
    const y = Math.max(top, Math.min(bottom, crosshair.value.y));
    return { y1: y, y2: y, opacity: crosshair.value.active ? 1 : 0 };
  });
  const dotProps = useAnimatedProps(() => ({ cx: geometry.value.lastX, cy: geometry.value.lastY,
    opacity: geometry.value.renderedBars && (mode === 'Line' || tradeStyle && geometry.value.lastIndex === prepared.value.candles.length - 1) ? 1 : 0 }));

  // The Trade screen coordinates gestures with its parent ScrollView. Forcing
  // a second Android root here would split those handlers across two trees.
  return <GestureHandlerRootView unstable_forceActive={!tradeStyle} style={{ height, width: '100%' }}>
    <GestureDetector gesture={gesture} touchAction={verticalPan ? 'none' : 'pan-y'}>
      <View collapsable={false} style={{ height }}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Defs>
            <ClipPath id={`plot-${id}`}><Rect x={0} y={top} width={plotW} height={bottom - top} /></ClipPath>
            <LinearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={paint.line} stopOpacity={terminal ? 0.24 : 0.55} /><Stop offset="1" stopColor={paint.line} stopOpacity={0} /></LinearGradient>
          </Defs>
          {[0, 0.25, 0.5, 0.75, 1].map(fraction => <React.Fragment key={fraction}>
            <Line x1={plotW * fraction} x2={plotW * fraction} y1={top} y2={bottom} stroke={paint.grid} strokeWidth={0.6} />
            <Line x1={0} x2={plotW} y1={top + fraction * (bottom - top)} y2={top + fraction * (bottom - top)} stroke={paint.grid} strokeWidth={0.6} />
          </React.Fragment>)}
          <G clipPath={`url(#plot-${id})`}>
            {visibleLevels.map(level => <ReferenceLevel key={level.label} level={level} geometry={geometry} prepared={prepared} plotW={plotW} top={top} bottom={bottom} />)}
            {mode === 'Line' ? <>
              {area && <AnimatedPath animatedProps={areaProps} fill={`url(#fill-${id})`} />}
              {terminal && <AnimatedPath animatedProps={lineProps} stroke={paint.line} strokeOpacity={0.13} strokeWidth={8} fill="none" />}
              <AnimatedPath animatedProps={lineProps} stroke={paint.line} strokeWidth={terminal ? 2.4 : 1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            </> : <>
              <AnimatedPath animatedProps={upWickProps} stroke={paint.up} strokeWidth={1} fill="none" />
              <AnimatedPath animatedProps={downWickProps} stroke={paint.down} strokeWidth={1} fill="none" />
              <AnimatedPath animatedProps={upProps} stroke={replay ? 'none' : paint.up} strokeWidth={0.8} fill={replay ? paint.up : 'none'} />
              <AnimatedPath animatedProps={downProps} stroke={replay ? 'none' : paint.down} strokeWidth={0.8} fill={paint.down} />
            </>}
            {average && <AnimatedPath animatedProps={averageProps} stroke={averageColor} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
            <AnimatedLine animatedProps={priceLineProps} x1={0} x2={plotW} stroke={tradeStyle ? paint.text : paint.price} strokeDasharray="4 4" strokeWidth={1} />
            <AnimatedCircle animatedProps={dotProps} r={tradeStyle ? 3 : 3.5} stroke={tradeStyle ? paint.text : 'none'} strokeWidth={1.25} fill={tradeStyle ? paint.price : paint.line} />
            <AnimatedLine animatedProps={crossXProps} y1={top} y2={bottom} stroke={paint.axis} strokeDasharray="4 4" />
            <AnimatedLine animatedProps={crossYProps} x1={0} x2={plotW} stroke={paint.axis} strokeDasharray="4 4" />
          </G>
          <ChartAxes latestPrice={latestPrice} prepared={prepared} viewport={viewport} crosshair={crosshair} geometry={geometry} width={width} height={height} plotW={plotW} precision={precision} frame={frame} paint={paint} levels={visibleLevels} clipId={`plot-${id}`} axisFontSize={axisFontSize} />
        </Svg>
      </View>
    </GestureDetector>
  </GestureHandlerRootView>;
});

function ReferenceLevel({ level, geometry, prepared, plotW, top, bottom }: { level: ChartPlotLevel; geometry: SharedValue<Geometry>; prepared: SharedValue<PreparedChartData>; plotW: number; top: number; bottom: number }) {
  const props = useAnimatedProps(() => {
    const g = geometry.value;
    const y = top + (g.high - level.price) / Math.max(Number.EPSILON, g.high - g.low) * (bottom - top);
    const latest = g.lastIndex >= 0 && g.lastIndex === prepared.value.candles.length - 1;
    return { y1: y, y2: y, opacity: latest && level.price >= g.low && level.price <= g.high ? 0.6 : 0 };
  });
  return <AnimatedLine animatedProps={props} x1={0} x2={plotW} stroke={level.color} strokeDasharray={level.label.startsWith('Prior') ? '2 6' : '6 5'} strokeWidth={0.8} />;
}

type Snapshot = { low: number; high: number; startTime: number; midTime: number; endTime: number; close: number; lastY: number; active: boolean; cursorPrice: number; cursorY: number; latest: boolean };
function ChartAxes({ prepared, viewport, crosshair, geometry, width, height, plotW, precision, latestPrice, frame, paint, levels, clipId, axisFontSize = 9 }: Values & Layout & { geometry: SharedValue<Geometry>; frame: string; paint: Paint; levels: ChartPlotLevel[]; clipId: string; axisFontSize?: number }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const lastSent = useSharedValue(0);
  const trailing = useSharedValue(0);
  useEffect(() => () => cancelAnimation(trailing), [trailing]);
  useAnimatedReaction(() => {
    const g = geometry.value;
    const view = clampViewport(viewport.value, prepared.value.candles.length);
    const candles = prepared.value.candles;
    const cursorY = Math.max(16, Math.min(height - 32, crosshair.value.y));
    return { low: g.low, high: g.high, startTime: candles[visibleCandleIndex(view, 0)]?.time ?? 0, midTime: candles[visibleCandleIndex(view, 0.5)]?.time ?? 0, endTime: candles[g.lastIndex]?.time ?? 0,
      close: candles[g.lastIndex]?.close ?? 0, lastY: g.lastY, active: crosshair.value.active, cursorY, latest: g.lastIndex >= 0 && g.lastIndex === candles.length - 1,
      cursorPrice: g.high - (cursorY - 16) / Math.max(1, height - 48) * (g.high - g.low) };
  }, (next, previous) => {
    // Only text is sent to React at a bounded rate; plot geometry never crosses
    // back to JS during a gesture. Native paths keep updating on the UI thread.
    cancelAnimation(trailing);
    const now = Date.now();
    if (!previous || next.active !== previous.active || now - lastSent.value >= 80) {
      lastSent.value = now;
      scheduleOnRN(setSnapshot, next);
      return;
    }
    // A paused/static chart still gets its final exact labels after motion ends.
    trailing.set(0);
    trailing.set(withDelay(90, withTiming(1, { duration: 0 }, finished => { if (finished) scheduleOnRN(setSnapshot, next); }), ReduceMotion.Never));
  });
  if (!snapshot) return null;
  const top = 16;
  const bottom = height - 32;
  // A quote can commit before the worklet publishes the new axis snapshot.
  // Share the order quote only at the live edge, keeping inspection independent.
  const close = snapshot.latest && latestPrice !== undefined && Number.isFinite(latestPrice) ? latestPrice : snapshot.close;
  const lastY = close === snapshot.close || snapshot.high <= snapshot.low ? snapshot.lastY
    : top + (snapshot.high - close) / (snapshot.high - snapshot.low) * (bottom - top);
  const markerY = Math.max(top + 12, Math.min(bottom - 12, snapshot.active ? snapshot.cursorY : lastY));
  const ticks = bottom - top < 4 * (axisFontSize + 6) ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  const time = (value: number) => {
    if (!Number.isFinite(value)) return '—';
    const utc = new Date(value).toISOString();
    if (frame === '1D' || snapshot.endTime - snapshot.startTime >= 2 * 86400000) return utc.slice(5, 10);
    if (snapshot.endTime - snapshot.startTime >= 86400000) return utc.slice(8, 16).replace('T', ' ');
    return utc.slice(11, 16);
  };
  return <>
    {snapshot.latest && <G clipPath={`url(#${clipId})`}>{levels.filter(level => !level.label.startsWith('Prior') && level.price >= snapshot.low && level.price <= snapshot.high).map(level => <SvgText key={level.label} x={7} y={Math.max(top + 8, top + (snapshot.high - level.price) / Math.max(Number.EPSILON, snapshot.high - snapshot.low) * (bottom - top) - 4)} fill={level.color} fontSize={8} fontFamily={fonts.medium}>{level.label.split(' · ')[0].toUpperCase()}</SvgText>)}</G>}
    {ticks.map(fraction => {
      const y = top + fraction * (bottom - top);
      const covered = Math.abs(y - markerY) < 14 + axisFontSize / 2;
      return <SvgText key={fraction} x={plotW + 8} y={y + 3} opacity={covered ? 0 : 1} fill={paint.axis} fontSize={axisFontSize} fontFamily={fonts.medium}>{(snapshot.high - fraction * (snapshot.high - snapshot.low)).toFixed(precision)}</SvgText>;
    })}
    {[snapshot.startTime, snapshot.midTime, snapshot.endTime].map((value, index) => {
      if (index === 1 && (plotW < 16 + 3 * time(value).length * axisFontSize * 0.68 || value === snapshot.startTime || value === snapshot.endTime)) return null;
      if (index === 2 && snapshot.startTime === snapshot.endTime) return null;
      return <SvgText key={index} x={8 + index / 2 * (plotW - 16)} y={height - 8} fill={paint.axis} fontSize={axisFontSize} fontFamily={fonts.medium} textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'}>{time(value)}</SvgText>;
    })}
    <Rect x={plotW + 2} y={markerY - 12} width={width - plotW - 2} height={24} rx={5} fill={paint.price} />
    <SvgText x={plotW + (width - plotW) / 2} y={markerY + 3.5} fill={paint.onPrice} fontSize={axisFontSize} fontFamily={fonts.bold} textAnchor="middle">{(snapshot.active ? snapshot.cursorPrice : close).toFixed(precision)}</SvgText>
  </>;
}

/** Independent text updates keep React OHLC rendering out of the gesture path. */
export function ChartReadout({ prepared, viewport, crosshair, plotW, precision, frame, axisColor, up, down, muted, inspectionOnly = false, am = false }: Values & { plotW: number; precision: number; frame: string; axisColor: string; up: string; down: string; muted: string; inspectionOnly?: boolean; am?: boolean }) {
  const [reading, setReading] = useState<{ candle: PreparedChartData['candles'][number]; active: boolean } | null>(null);
  const lastSent = useSharedValue(0);
  const trailing = useSharedValue(0);
  useEffect(() => () => cancelAnimation(trailing), [trailing]);
  useAnimatedReaction(() => {
    if (inspectionOnly && !crosshair.value.active) return null;
    const candles = prepared.value.candles;
    const view = clampViewport(viewport.value, candles.length);
    const ratio = crosshair.value.active ? (crosshair.value.x - 8) / Math.max(1, plotW - 16) : 1;
    const index = visibleCandleIndex(view, ratio);
    return { candle: candles[index], active: crosshair.value.active };
  }, (next, previous) => {
    cancelAnimation(trailing);
    if (!next?.candle) {
      if (previous?.candle) scheduleOnRN(setReading, null);
      return;
    }
    const now = Date.now();
    if (!previous?.candle || next.active !== previous.active || now - lastSent.value >= 80) {
      lastSent.value = now;
      scheduleOnRN(setReading, next);
      return;
    }
    trailing.set(0);
    trailing.set(withDelay(90, withTiming(1, { duration: 0 }, finished => { if (finished) scheduleOnRN(setReading, next); }), ReduceMotion.Never));
  });
  const candle = reading?.candle;
  if (inspectionOnly && !reading?.active) return null;
  const direction = candle ? Math.sign(candle.close - candle.open) : 0;
  const arrow = direction > 0 ? '↗ ' : direction < 0 ? '↘ ' : '→ ';
  const closeColor = direction > 0 ? up : direction < 0 ? down : muted;
  return <View pointerEvents={inspectionOnly ? 'none' : undefined} style={inspectionOnly ? { position: 'absolute', left: 8, right: 8, bottom: 32, zIndex: 2, padding: 8, borderRadius: 12, backgroundColor: '#FFFFFFF2', gap: 4 } : { gap: 4 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4, minHeight: 20 }}>
      {(['open', 'high', 'low', 'close'] as const).map((key, index) => <View key={key} style={{ flex: 1, flexBasis: plotW < 280 ? '44%' : '20%', flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
        <Label size={inspectionOnly ? 11 : 9} color={muted}>{['O', 'H', 'L', 'C'][index]}</Label><Label size={inspectionOnly ? 11 : 9} color={key === 'close' ? closeColor : muted}>{candle ? `${key === 'close' ? arrow : ''}${candle[key].toFixed(precision)}` : '—'}</Label>
      </View>)}
    </View>
    {candle && <Label size={inspectionOnly ? 11 : 9} color={axisColor}>
      {am ? (reading?.active ? 'የተመረጠው ሻማ' : 'የመጨረሻው የሚታይ ሻማ') : (reading?.active ? 'Selected bar' : 'Latest visible bar')} · {frame === '1D'
        ? `${new Date(candle.time).toISOString().slice(0, 10)} · ${am ? 'የUTC ቀን' : 'UTC date anchor'}`
        : `${new Date(candle.time).toISOString().slice(0, 16).replace('T', ' ')} UTC · ${am ? 'የመክፈቻ ሰዓት' : 'open time'}`}
    </Label>}
  </View>;
}
