import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { exercises, type CourseLanguage } from '../lib/lessonExercises';
import type { Attempt } from '../lib/lessonAttempts';
import { fonts } from '../lib/theme';
import { Label } from './design';

type OHLC = [open: number, high: number, low: number, close: number];
const bars: Record<string, OHLC[]> = {
  candles: [[100, 106, 98, 103]],
  timeframes: [[100, 104, 99, 102], [102, 109, 100, 105], [105, 106, 95, 97], [97, 103, 96, 101], [101, 106, 100, 104]],
  'chart-types': [[102, 107, 97, 105], [105.5, 107, 104, 105]],
  'swing-points': [[99, 102, 98, 101], [101, 106, 100, 103], [103, 104, 99, 100]],
  support: [[101, 101.2, 99.8, 100.4], [100.4, 101.3, 100.3, 101], [101, 101.1, 100.2, 100.6], [100.6, 101.4, 100.5, 101.2]],
  'trade-journal': [[101, 102, 98, 99]],
  backtesting: [[100, 103, 99, 102], [102, 104, 101, 103], [103, 104, 98, 100], [100, 101, 96, 97], [97, 100, 96, 99]],
};
const zones: Record<string, [number, number]> = { match: [99.8, 100.2], low: [99.6, 99.8], high: [100.2, 100.4] };
const candleMarks: Record<string, [number, number, number, number]> = {
  match: [100, 103, 106, 98], range: [98, 106, 103, 100], top: [103, 106, 100, 98],
};
const swingIndex: Record<string, number> = { first: 0, match: 1, last: 2 };

/** These small, synthetic charts need exact OHLC labels and a text alternative.
 * Hidden bars stay outside both the SVG and the accessibility tree.
 */
export function LessonChart({ id, language, attempt }: { id: string; language: CourseLanguage; attempt: Attempt }) {
  const series = bars[id];
  if (!series) return null;
  const am = language === 'am';
  if (exercises[id].kind === 'reflect' && !attempt.checked)
    return <Label muted>{am ? 'ማስታወሻዎን እስኪያስቀምጡ ድረስ የሚቀጥለው መረጃ ተደብቋል።' : 'The next bars stay hidden until you save your note.'}</Label>;
  const lineOnly = id === 'chart-types' && !attempt.step;
  const selected = attempt.answers[0];
  const choice = exercises[id].choices.find(x => x.id === selected);
  const zone = id === 'support' ? zones[selected] : undefined;
  const low = lineOnly ? 104 : id === 'support' ? 99.5 : Math.min(...series.map(x => x[2]));
  const high = lineOnly ? 106 : Math.max(...series.map(x => x[1]));
  const x = (i: number) => 10 + 228 * (i + 0.5) / series.length;
  const y = (price: number) => 160 - 130 * (price - low) / (high - low);
  const levels = lineOnly ? [105] : id === 'support' ? [99.8, 100.2]
    : id === 'swing-points' ? [102, 106, 104] : id === 'candles' ? [98, 100, 103, 106]
      : id === 'chart-types' ? [97, 104, 105] : [low, high];
  const description = lineOnly ? (am ? 'የመዝጊያ መስመር' : 'Close-only line') :
    (am ? 'መክፈቻ · ከፍተኛ · ዝቅተኛ · መዝጊያ' : 'Open · High · Low · Close');
  const markedCandle = id === 'candles' ? candleMarks[selected] : undefined;
  return <View style={{ backgroundColor: '#1B2821', borderRadius: 18, padding: 12, gap: 6 }}>
    <Label size={12} color="#D1E7D8">{am ? 'የልምምድ ግራፍ' : 'Simulated chart'}</Label>
    <Svg aria-hidden width="100%" height={180} viewBox="0 0 300 180">
      {zone && <Rect x={6} width={228} y={y(zone[1])} height={y(zone[0]) - y(zone[1])} fill="#C8F169" fillOpacity={0.28} stroke="#C8F169" />}
      {levels.map(price => <React.Fragment key={price}>
        <Line x1={5} x2={236} y1={y(price)} y2={y(price)} stroke="#617368" strokeDasharray="4,4" />
        <SvgText x={241} y={y(price) + (id === 'chart-types' && price === 104 ? 9 : 5)} fontSize={14} fontFamily={fonts.bold} fill="white">{price}</SvgText>
      </React.Fragment>)}
      {lineOnly ? <Path d={series.map((bar, i) => (i ? 'L' : 'M') + x(i) + ',' + y(bar[3])).join(' ')} stroke="#C8F169" strokeWidth={4} /> :
        series.map(([open, top, bottom, close], i) => {
          const color = close >= open ? '#4BE4BB' : '#FF988C';
          return <React.Fragment key={i}>
            <Line x1={x(i)} x2={x(i)} y1={y(top)} y2={y(bottom)} stroke={color} strokeWidth={3} />
            <Rect x={x(i) - 14} width={28} y={Math.min(y(open), y(close))} height={Math.max(3, Math.abs(y(open) - y(close)))} fill={color} />
            {id === 'swing-points' && swingIndex[selected] === i && <Circle cx={x(i)} cy={y(top)} r={8} fill="none" stroke="#C8F169" strokeWidth={3} />}
          </React.Fragment>;
        })}
      {markedCandle && <>
        <Rect x={x(0) - 21} width={42} y={y(markedCandle[1])} height={y(markedCandle[0]) - y(markedCandle[1])} stroke="#C8F169" strokeWidth={3} fill="none" />
        {markedCandle.slice(2).map(price => <Circle key={price} cx={x(0)} cy={y(price)} r={5} fill="#C8F169" />)}
      </>}
    </Svg>
    <Label color="#D1E7D8" size={13}>{description}</Label>
    {series.map((bar, i) => <Label key={i} color="white" size={14}>{(i + 1) + '    ' + (lineOnly ? bar[3] : bar.join('  ·  '))}</Label>)}
    {choice && <Label color="#C8F169">{(am ? 'ምርጫ · ' : 'Selected · ') + choice.label[language]}</Label>}
  </View>;
}
