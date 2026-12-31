import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';
import { Candle } from '../lib/market';
import { fonts } from '../lib/theme';
import { candleSlots, ExerciseCandle } from './ExerciseCandle';

/** A contained SVG chart keeps the prediction exercise identical across platforms. */
export function PredictionChart({ candles: source, precision, indicators, revealed, split, current = false, fullHistory = false, height = 320, am = false }: {
  candles: Candle[]; precision: number; indicators: boolean; revealed: boolean; split: number; current?: boolean; fullHistory?: boolean; height?: number; am?: boolean;
}) {
  const [width, setWidth] = useState(0);
  // Keep five empty slots so the reveal doesn't move the decision point.
  // Slice off the hidden suffix before computing bounds, averages or labels.
  const history = current || revealed ? source : source.slice(0, split);
  if (!history.length) return null;
  const right = Math.max(8, width - 56), bottom = height - 28, top = current ? 40 : 16;
  const recent = Math.max(13, Math.min(32, Math.floor((right - 8) / 12) - 5));
  const start = current || fullHistory ? 0 : Math.max(0, split - recent);
  const candles = history.slice(start);
  const slots = candleSlots(8, right, current ? candles.length : split - start + 5);
  const x = slots.x;
  const averages = indicators ? candles.map((_, index) => {
    const n = start + index;
    return n < 6 ? null : history.slice(n - 6, n + 1).reduce((sum, item) => sum + item.close, 0) / 7;
  }) : [];
  const visibleAverages = averages.filter(value => value !== null);
  const low = Math.min(...candles.map(item => item.low), ...visibleAverages);
  const high = Math.max(...candles.map(item => item.high), ...visibleAverages);
  // Expand the shared price domain for volatile intervals. Never truncate individual wicks or bodies.
  const tallest = Math.max(...candles.map(item => Math.abs(item.open - item.close)));
  const span = Math.max((high - low) * 1.32, 4 * Math.pow(10, -precision),
    current ? 0 : tallest * (bottom - top) / Math.max(28, slots.body * 5.5));
  const min = (low + high - span) / 2, max = min + span;
  const y = (value: number) => top + (max - value) / span * (bottom - top);
  const last = candles[candles.length - 1];
  const averagePath = averages.map((value, i) => value === null ? '' : `${!i || averages[i - 1] === null ? 'M' : 'L'}${x(i)},${y(value)}`).join(' ');
  const intraday = candles.length > 1 && candles[1].time - candles[0].time < 86400000;
  const decision = x(split - start - 0.5);
  const futureEdge = x(split - start + 4.5);
  const lastIndex = candles.length - 1;
  const timeWidth = x(lastIndex) - x(0);
  const labelWidth = intraday ? 72 : 36;
  const times = timeWidth >= labelWidth * 3.3 ? [0, Math.floor(lastIndex / 2), lastIndex]
    : timeWidth >= labelWidth * 2.2 ? [0, lastIndex] : [lastIndex];
  const ticks = bottom - top < 100 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  const description = am
    ? `የልምምድ ገበታ፣ ${candles.length} ሻማዎች። ${revealed ? 'አምስቱ አዲስ ሻማዎች ታይተዋል።' : 'የወደፊት ሻማዎች ተደብቀዋል።'}`
    : `Simulated candlestick chart, ${candles.length} candles. ${current ? 'Latest close ' + last.close.toFixed(precision) : revealed ? 'The next five candles are now revealed.' : 'Future candles are hidden.'}`;
  return <View accessible accessibilityRole="image" accessibilityLabel={description}
    onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    style={{ height, borderRadius: 22, overflow: 'hidden', backgroundColor: current ? '#315657' : 'transparent' }}>
    {width > 0 && <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {ticks.map(fraction => {
        const value = min + (max - min) * fraction;
        return <React.Fragment key={fraction}>
          <Line x1={8} x2={right} y1={y(value)} y2={y(value)} stroke="#DFF7EE26" />
          <SvgText x={right + 5} y={y(value) + 3} fontSize={10} fill="#C6E4D8" fontFamily={fonts.medium}>{value.toFixed(precision)}</SvgText>
        </React.Fragment>;
      })}
      {!current && <>
        <Path d={`M${decision} ${top}H${futureEdge}V${bottom}H${decision}Z`} fill="#D5FBE91A" />
        <Line x1={decision} x2={decision} y1={top} y2={bottom} stroke="#C6E4D8" strokeDasharray="4 4" />
        {!revealed && <SvgText x={(decision + futureEdge) / 2} y={(top + bottom) / 2 + 6} textAnchor="middle" fontSize={17} fill="#D9F7E8" fontFamily={fonts.bold}>?</SvgText>}
      </>}
      {candles.map((item, index) => <ExerciseCandle key={item.time} slots={slots} index={index} y={y}
        open={item.open} high={item.high} low={item.low} close={item.close}
        color={item.close >= item.open ? (current ? '#60C484' : '#62E1A9') : (current ? '#F18483' : '#FF918D')} />)}
      {indicators && averagePath && <Path d={averagePath} stroke="#F7D97A" strokeWidth={1.7} fill="none" />}
      {times.map(position => {
        const iso = new Date(candles[position].time).toISOString();
        const anchor = times.length === 1 ? 'middle' : position === 0 ? 'start' : position === lastIndex ? 'end' : 'middle';
        const labelX = times.length === 1 ? (x(0) + x(lastIndex)) / 2 : x(position);
        return <SvgText key={position} x={labelX} y={height - 10} textAnchor={anchor} fill="#E3F2F0" fontSize={10} fontFamily={fonts.medium}>{iso.slice(5, 10)}{intraday ? ` ${iso.slice(11, 16)}Z` : ''}</SvgText>;
      })}
    </Svg>}
  </View>;
}
