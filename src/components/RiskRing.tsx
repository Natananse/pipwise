import React from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { money } from '../lib/market';
import { formatRisk, type OrderRisk } from '../lib/orderRisk';
import { Label } from './design';

export function RiskRing({ risk }: { risk: OrderRisk }) {
  const ready = 'percent' in risk;
  const percent = formatRisk(ready ? risk.percent : null);
  const color = ready ? ({ green: '#18754D', amber: '#8A641B', red: '#B33F48' } as const)[risk.band] : '#62695F';
  const circumference = 2 * Math.PI * 23;
  return <View accessible accessibilityLabel={ready ? `Estimated loss at manual stop target ${percent} of equity including fees` : risk.reason} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={56} height={56} viewBox="0 0 56 56" style={{ position: 'absolute' }} aria-hidden><Circle cx={28} cy={28} r={23} stroke="#DDE2D7" strokeWidth={4} fill="none" /><Circle cx={28} cy={28} r={23} stroke={color} strokeWidth={4} fill="none" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - (ready ? Math.min(1, risk.percent / 100) : 0))} transform="rotate(-90 28 28)" strokeLinecap="round" /></Svg>
      <Label bold size={10} color={color}>{percent}</Label>
    </View>
    <View style={{ flex: 1, gap: 3 }}><Label bold size={13}>Risk at stop target</Label><Label muted size={11}>{ready ? `${money(risk.amount)} · ${percent} of equity, including fees` : risk.reason}</Label><Label muted size={10}>Manual target · no automatic exit or guaranteed loss limit</Label></View>
  </View>;
}
