import React from 'react';
import { Line, Rect } from 'react-native-svg';

/** Keep SVG units equal to dp. Center sparse examples without stretching their bodies. */
export function candleSlots(left: number, right: number, count: number, minimumSlots = 18) {
  const step = Math.min(16, Math.max(0, right - left) / Math.max(minimumSlots, count));
  return {
    x: (index: number) => (left + right) / 2 + (index - (count - 1) / 2) * step,
    body: step * 0.6,
    wick: Math.min(1, step * 0.3),
  };
}

export function ExerciseCandle({ slots, index, y, open, high, low, close, color }: {
  slots: ReturnType<typeof candleSlots>; index: number; y: (price: number) => number;
  open: number; high: number; low: number; close: number; color: string;
}) {
  const x = slots.x(index);
  const first = y(open), last = y(close);
  const height = Math.max(1, Math.abs(last - first));
  return <>
    <Line x1={x} x2={x} y1={y(high)} y2={y(low)} stroke={color} strokeWidth={slots.wick} />
    <Rect x={x - slots.body / 2} y={(first + last - height) / 2} width={slots.body} height={height} fill={color} />
  </>;
}
