import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Lesson } from '../lib/lessons';
import { Icon } from './design';
import { useReferenceColors } from './reference';

const pine = '#042E25';
const topicIcons: Record<string, Lesson['icon']> = {
  'realistic-expectations': 'trophy-outline',
  'practice-first': 'school-outline',
  participants: 'people-outline',
  forex: 'globe-outline',
};

export function ChapterBackdrop() {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={{ position: 'absolute', inset: 0 }}>
    <Svg width="100%" height="100%" viewBox="0 0 350 100" preserveAspectRatio="none" accessible={false}>
      <Defs>
        <LinearGradient id="chapterEmerald" x1="0%" y1="70%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={pine} />
          <Stop offset=".55" stopColor="#075440" />
          <Stop offset="1" stopColor="#087457" />
        </LinearGradient>
        <LinearGradient id="chapterSheen" x1="0%" y1="100%" x2="100%" y2="0%">
          <Stop offset="0" stopColor="#72E8B5" stopOpacity="0" />
          <Stop offset="1" stopColor="#A8FFDB" stopOpacity=".28" />
        </LinearGradient>
      </Defs>
      <Rect width="350" height="100" fill="url(#chapterEmerald)" />
      <Path d="M60 102 C198 84 184 0 308 -9 C224 11 240 103 60 102Z" fill="url(#chapterSheen)" />
      <Path d="M60 102 C198 84 184 0 308 -9" fill="none" stroke="#CAFFE4" strokeOpacity=".23" />
      <Path d="M175 104 Q315 88 356 8 L356 105Z" fill="#032E24" opacity=".27" />
    </Svg>
  </View>;
}

/** A bend in the path runs from the centre of one tile to the next.
 * Keep the arrowhead the same size when the screen rotates. */
export function LessonArrow({ width, tile, reverse, done, current, compact }: {
  width: number; tile: number; reverse: boolean; done: boolean; current: boolean; compact: boolean;
}) {
  const c = useReferenceColors();
  const height = compact ? 42 : 50;
  const start = reverse ? width - tile / 2 : tile / 2;
  const end = width - start;
  const mid = height / 2;
  const bend = Math.min(mid - 8, Math.abs(end - start) / 3) * (reverse ? -1 : 1);
  const color = done || current ? c.green : c.muted;
  return <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
    accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
    <Path d={`M${start} 0 Q${start} ${mid} ${start + bend} ${mid} H${end - bend} Q${end} ${mid} ${end} ${height - 6}`}
      stroke={color} strokeWidth={done || current ? 2.8 : 2} strokeDasharray={done ? undefined : '3 7'} strokeLinecap="round" fill="none" />
    <Path d={`M${end - 6} ${height - 12} l6 6 6 -6`} stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>;
}

export function LessonTile({ size, item, done, active, last }: {
  size: number; item: Lesson; done: boolean; active: boolean; last: boolean;
}) {
  const c = useReferenceColors();
  const radius = size * 0.29;
  return <View style={{ alignSelf: 'stretch', width: size, alignItems: 'center' }}>
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: active ? '#075440' : c.line, paddingBottom: 4 }}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', borderRadius: radius,
        borderWidth: active ? 2 : 1.5, borderColor: active ? '#0A8965' : c.line,
        backgroundColor: done ? '#006B50' : active ? '#D3F6E4' : c.white }}>
        {done ? <Icon name="checkmark" size={size * .51} color="white" />
          : item.id === 'why-people-trade' ? <Svg width={size * .72} height={size * .72} viewBox="0 0 60 60" accessible={false}>
            <Circle cx={30} cy={30} r={25} fill="#70DEAC" stroke={pine} strokeWidth={2} />
            <Circle cx={30} cy={30} r={16} fill="#F7FFFA" stroke={pine} strokeWidth={2} />
            <Circle cx={30} cy={30} r={6} fill="#0A8965" stroke={pine} strokeWidth={1.8} />
            <Path d="M30 30 L52 8 M51 9 L51 3 L43 11 V17 H49 L57 9 Z" stroke={pine} strokeWidth={2} strokeLinejoin="round" fill="#FFD789" />
          </Svg> : <Icon name={topicIcons[item.id] ?? item.icon} size={size * .46} color={active ? pine : c.muted} />}
      </View>
      {!active && <View style={{ position: 'absolute', bottom: -3, right: -3, backgroundColor: c.green,
        borderRadius: 14, borderWidth: 2, borderColor: c.bg, padding: 5 }}>
        <Icon name="lock-closed" size={13} color={c.bg} />
      </View>}
    </View>
    {/* A long translation or larger type can make the text taller than its tile. */}
    {!last && <View style={{ width: active ? 2.8 : 2, flex: 1, backgroundColor: active ? c.green : c.muted }} />}
  </View>;
}
